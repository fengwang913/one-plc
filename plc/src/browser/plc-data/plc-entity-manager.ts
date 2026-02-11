import { injectable, inject } from '@theia/core/shared/inversify';
import { Emitter, Event } from '@theia/core';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ParsedPouFile, PlcItem, PlcXmlParser } from './plc-xml-parser';
import { PlcTreeNode } from './plc-tree-protocol';
// import { XMLBuilder } from 'fast-xml-parser';
import { URI } from '@theia/core/lib/common';
import { BinaryBuffer } from '@theia/core/lib/common/buffer';
import { NodeTransformer } from '../transformers/plc-transformer-protocol';
import { PouTransformer } from '../transformers/pou-transformer';
import { VariablesTransformer } from '../transformers/variables-transformer';
import { BodyTransformer } from '../transformers/body-transformer';
import { ResourceTransformer } from '../transformers/resource-transformer';


const HANDLED_TYPES: string[] = ['POUVariables', 'POUBody', 'Task', 'POUInstance', 'GlobalVars'];
@injectable()
export class PlcEntityManager {
    private dirty = false;
    private rootItem: PlcItem | undefined;
    private currentSelection: PlcTreeNode | undefined;
    private transformers: Map<string, NodeTransformer> = new Map();

   constructor(
        @inject(PlcXmlParser) protected readonly xmlParser: PlcXmlParser,
        @inject(FileService) protected readonly fileService: FileService,
        @inject(WorkspaceService) protected readonly workspaceService: WorkspaceService,
    ) {
        // 在构造函数中注册所有转换器
        this.registerTransformers();
    }

    // 数据变更事件：通知 TreeModel 重新渲染
    protected readonly onDataChangedEmitter = new Emitter<PlcItem>();
    readonly onDataChanged: Event<PlcItem> = this.onDataChangedEmitter.event;

    // 选中变更事件：通知 DetailWidget 更新内容
    protected readonly onSelectionChangedEmitter = new Emitter<PlcTreeNode | undefined>();
    readonly onSelectionChanged: Event<PlcTreeNode | undefined> = this.onSelectionChangedEmitter.event;

    /** 1. 设置根数据（在 Parser 解析完后调用） */
    setRoot(root: PlcItem): void {
        this.rootItem = root;
        console.log(`[Manager] Root set: ${root.name}, Children: ${root.children?.length || 0}`);
        this.onDataChangedEmitter.fire(root);
    }

    private registerTransformers(): void {
        const list: NodeTransformer[] = [
            new PouTransformer(),
            new VariablesTransformer(),
            new BodyTransformer(),
            new ResourceTransformer(),
            // 未来可以继续添加 DataTypeTransformer, ResourceTransformer 等
        ];
        list.forEach(t => {
            this.transformers.set(t.type, t);
            // 特殊处理：让 VariablesTransformer 也能处理 GlobalVars 类型
            if (t.type === 'POUVariables') {
                this.transformers.set('GlobalVars', t);
            }
        });
    }

    /** 2. 获取根数据 */
    getRoot(): PlcItem | undefined {
        return this.rootItem;
    }

    /** 3. 递归查找业务数据 */
    findItemById(id: string, current: PlcItem | undefined = this.rootItem): PlcItem | undefined {
        if (!current) return undefined;
        if (current.id === id) return current;
        if (current.children) {
            for (const child of current.children) {
                const found = this.findItemById(id, child);
                if (found) return found;
            }
        }
        return undefined;
    }

    /** 4. 选中节点状态同步 */
    setSelection(node: PlcTreeNode | undefined): void {
        this.currentSelection = node;
        this.onSelectionChangedEmitter.fire(node);
    }

    getSelection(): PlcTreeNode | undefined {
        return this.currentSelection;
    }

    /** 5. 核心：统一的节点添加逻辑 */
    async addChildNode(parentOrId: string | PlcItem, name: string, nodeKind: string, extraData: any = {}): Promise<PlcItem | undefined> {
        // 兼容 ID 或 对象
        const parentId = typeof parentOrId === 'string' ? parentOrId : parentOrId.id;
        const parentNode = this.findItemById(parentId);

        if (!parentNode) {
            console.error('❌ [Manager] Cannot find parent node in memory tree:', parentId);
            return undefined;
        }

        // --- 监控点 A: 输入参数校验 ---
        console.group(`🚀 [Action: Add Node] ${nodeKind}`);
        console.log('1. Target Parent:', parentNode.name, `(Type: ${parentNode.type})`);
        console.log('2. Metadata Received:', extraData);

        // A. 构造业务数据对象
        const timestamp = Date.now();
        const newItem: PlcItem = {
            id: `${nodeKind.toLowerCase()}:${name}:${timestamp}`,
            name: name,
            type: nodeKind as any,
            metadata: { ...extraData },
            children: []
        };

        // 如果是 POU，预设变量和主体子项
        if (nodeKind === 'POU') {
            newItem.children = [
                { id: `pou:${name}:vars`, name: 'Variables', type: 'POUVariables' },
                { id: `pou:${name}:body`, name: 'Body', type: 'POUBody', metadata: { language: extraData.language } }
            ];
            console.log('3. POU Structure initialized with 2 internal nodes.');
        }
        // 针对 Task 的特殊初始化
        if (nodeKind === 'Task') {
            // Task 通常是叶子节点，metadata 包含优先级和频率
            newItem.metadata = {
                priority: extraData.priority ?? 20,
                interval: extraData.interval ?? 'T#20ms'
            };
            console.log(`[Manager] Task "${name}" metadata set:`, newItem.metadata);
        }
            
        else if (nodeKind === 'Resource') {
            newItem.children = [
                { id: `res:${name}:tasks`, name: 'Tasks', type: 'Folder' as any }, // 修改为 Folder 类型更通用
                { id: `res:${name}:globals`, name: 'GlobalVars', type: 'GlobalVars' as any, metadata: { variables: [] } }
            ];
            console.log('3. Resource Structure initialized with Tasks folder and GlobalVars node.');
        }

        // B. 挂载到内存树
        if (!parentNode.children) parentNode.children = [];
        parentNode.children.push(newItem);

        // C. 处理物理文件持久化 (仅限 POU)
        if (nodeKind === 'POU') {
            console.log('4. Triggering Physical File Creation...');
            await this.generatePhysicalFile(name, extraData);
        }

        // D. 状态标记与事件触发
        this.dirty = true;
        if (this.rootItem) {
            // 这里是关键：fire 之后，TreeModel 会触发 refresh()
            console.log('5. Firing onDataChanged with updated root.');
            this.onDataChangedEmitter.fire(this.rootItem);
        }

        console.log(`✅ [Manager] Node "${name}" successfully added to memory.`);
        return newItem;
    }

    /** 6. 生成物理代码文件 */
    private async generatePhysicalFile(name: string, metadata: any): Promise<void> {
        const lang = (metadata.language || 'ST').toLowerCase();
        const type = metadata.pouType || 'Program';
        const fileName = `${name}.${lang}`;
        
        try {
            const rootUri = await this.getWorkspaceRoot();
            const fileUri = rootUri.resolve(fileName);

            if (await this.fileService.exists(fileUri)) {
                console.warn(`[Manager] File ${fileName} already exists.`);
                return;
            }

            const templateString = lang === 'st' 
                ? this.getSTTemplate(name, type) 
                : `// ${type} ${name}\n// Logic for ${lang.toUpperCase()}`;

            const buffer = BinaryBuffer.fromString(templateString);
            await this.fileService.createFile(fileUri, buffer);
            
            console.log(`✅ [Manager] Physical file created: ${fileUri.toString()}`);
        } catch (e) {
            console.error(`❌ [Manager] Failed to create physical file:`, e);
        }
    }

    /** 7. 更新 JSON 里的字段 */
    updateItem(id: string, updates: Partial<PlcItem>): void {
        const item = this.findItemById(id);
        if (!item) return;

        if (updates.metadata) {
            item.metadata = { ...item.metadata, ...updates.metadata };
        }
        Object.assign(item, updates);

        this.dirty = true;
        if (this.rootItem) {
            this.onDataChangedEmitter.fire(this.rootItem);
        }
    }

    // /** 8. 辅助：持久化整个项目 XML */
    // async saveToDisk(): Promise<void> {
    //     if (!this.rootItem) return;

    //     try {
    //         const xmlBuilder = new XMLBuilder({ ignoreAttributes: false, format: true });
    //         // 注意：这里需要根据你的 xml-parser 逻辑反向转换数据结构
    //         const xmlContent = xmlBuilder.build({ project: this.rootItem }); 

    //         const rootUri = await this.getWorkspaceRoot();
    //         const fileUri = rootUri.resolve('project.xml');
    //         await this.fileService.write(fileUri, xmlContent);
            
    //         this.dirty = false;
    //         console.info("✅ Project XML Saved");
    //     } catch (e) {
    //         console.error("❌ Save Failed:", e);
    //     }
    // }

    private getSTTemplate(name: string, type: string): string {
        const upperType = type.toUpperCase();
        return `${upperType} ${name}\nVAR\n\t// Add variables\nEND_VAR\n\n// Add logic\n\nEND_${upperType}`;
    }

    private async getWorkspaceRoot(): Promise<URI> {
        const workspace = this.workspaceService.workspace;
        if (!workspace) throw new Error('No workspace opened');
        return new URI(workspace.resource.toString());
    }

    updateNodeMetadata(id: string, metadata: any): void {
        const item = this.findItemById(id);
        if (!item) return;

        item.metadata = { ...item.metadata, ...metadata };
        
        // 自动寻找父节点并同步变量（如果当前是变量节点）
        if (item.type === 'POUVariables' || item.type === 'GlobalVars') {
            const parent = this.findParentOf(id, this.rootItem);
            if (parent && metadata.variables) {
                parent.metadata = { ...parent.metadata, variables: metadata.variables };
            }
        }

        this.dirty = true;
        this.onDataChangedEmitter.fire(this.rootItem!); 
    }

    /** 8. 辅助：持久化整个项目 XML */
    async saveToDisk(): Promise<void> {
        if (!this.rootItem) {
            console.error("❌ [Manager] Save failed: No root item loaded.");
            return;
        }

        try {
            // 获取序列化后的文本 (String)
            const xmlContent = this.getSerializedXml();
            if (this.rootItem) {
                    const pous = this.rootItem.children?.find(c => c.type === 'POUs');
                    pous?.children?.forEach(pou => {
                        const varNode = pou.children?.find(c => c.type === 'POUVariables');
                        console.log(`[Final Sync Check] POU: ${pou.name}, Vars in ChildNode:`, varNode?.metadata?.variables?.length);
                    });
                }
            // 【调试点 3】：最后检查
            console.log('🚀 [Debug] Final XML Length:', xmlContent.length);
            console.log('🚀 [Debug] XML Preview (First 200 chars):', xmlContent.substring(0, 200));

            const rootUri = await this.getWorkspaceRoot();
            const fileUri = rootUri.resolve('project.xml');
            
            // ✅ 修复：直接传入 xmlContent 字符串，不再包装成 BinaryBuffer
            // 如果你的 Theia 版本强制要求 Buffer，请确认导入的是哪个 write
            await this.fileService.write(fileUri, xmlContent);
            
            this.dirty = false;
            console.info("✅ [Manager] Project XML saved to:", fileUri.toString());
        } catch (e) {
            console.error("❌ [Manager] Save Failed:", e);
        }
    }

    // getSerializedXml(): string {
    //     console.log('DEBUG: Full Memory Tree', JSON.stringify(this.rootItem, null, 2));
    //     if (!this.rootItem) throw new Error('Root item is missing');

    //     // 【调试点 1】：检查内存树状态
    //     console.group('🔍 [Debug] XML Serialization Started');
    //     console.log('Root Name:', this.rootItem.name);

    //     // 检查 POUs 文件夹是否存在
    //     const pousFolder = this.rootItem.children?.find(c => c.type === 'POUs');
    //     console.log('POUs Folder found:', !!pousFolder, 'Children count:', pousFolder?.children?.length);
    //     // 1. 获取当前时间（格式化为 XML 标准格式）
    //     const now = new Date().toISOString().split('.')[0]; 

    //     // 2. 这里的骨架是固定的，符合你提供的标准格式
    //     let xml = `<?xml version='1.0' encoding='utf-8'?>
    // <project xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="http://www.plcopen.org/xml/tc6_0201">
    // <fileHeader companyName="OpenSourceAI" productName="GeminiPLC" productVersion="1" creationDateTime="${now}"/>
    // <contentHeader name="${this.rootItem.name || '未命名'}" modificationDateTime="${now}">
    //     <coordinateInfo>
    //     <fbd><scaling x="0" y="0"/></fbd>
    //     <ld><scaling x="0" y="0"/></ld>
    //     <sfc><scaling x="0" y="0"/></sfc>
    //     </coordinateInfo>
    // </contentHeader>
    // <types>
    //     <dataTypes>
    //     ${this.serializeByKind('DataType')}
    //     </dataTypes>
    //     <pous>
    //     ${this.serializeByKind('POU')}
    //     </pous>
    // </types>
    // <instances>
    //     <configurations>
    //     <configuration name="config">
    //         ${this.serializeByKind('Resource')}
    //     </configuration>
    //     </configurations>
    // </instances>
    // </project>`;

    //     return xml;
    // }

    // /** 找到所有属于该类型的节点并序列化它们 */
    // private serializeByKind(kind: 'POU' | 'Resource' | 'DataType'): string {
    //     const nodes: PlcItem[] = [];
        
    //     // 简单的递归查找函数
    //     const collect = (item: PlcItem) => {
    //         if (item.type === kind) nodes.push(item);
    //         item.children?.forEach(collect);
    //     };

    //     if (this.rootItem) collect(this.rootItem);

    //     // 调用之前的 serializeNode 处理这些节点
    //     return nodes.map(node => this.serializeNode(node, 3)).join('\n');
    // }
    // private serializeNode(item: PlcItem, depth: number): string {
    //     const indent = '  '.repeat(depth);
    //     let nodeXml = '';

    //     // 【调试点 2】：监控每个节点的序列化过程
    //     console.log(`${indent}> Serializing: [${item.type}] ${item.name}`);

    //     switch (item.type) {
    //         case 'POU':
    //             if (!item.metadata?.pouType) {
    //                 console.warn(`⚠️ [Serialize] POU "${item.name}" missing pouType, defaulting to 'program'`);
    //             }
    //             const pType = item.metadata?.pouType || 'program';
    //             nodeXml += `${indent}<pou name="${item.name}" pouType="${pType}">\n`;
    //             nodeXml += this.serializeChildren(item, depth + 1);
    //             nodeXml += `${indent}</pou>\n`;
    //             break;

    //         case 'POUVariables':
    //             nodeXml += `${indent}<interface>\n`;
                
    //             // 1. 处理函数返回类型 (如果有)
    //             if (item.metadata?.returnType) {
    //                 const rt = item.metadata.returnType.toUpperCase();
    //                 nodeXml += `${indent}  <returnType><${rt}/></returnType>\n`;
    //             }

    //             // 2. 按分类对变量进行分组
    //             const vars = item.metadata?.variables || [];
    //             const groupedVars: Record<string, any[]> = {};

    //             vars.forEach((v: any) => {
    //                 // 获取对应的 XML 标签名，默认为 localVars
    //                 const scope = CATEGORY_TO_XML_SCOPE[v.category] || 'localVars';
    //                 if (!groupedVars[scope]) {
    //                     groupedVars[scope] = [];
    //                 }
    //                 groupedVars[scope].push(v);
    //             });

    //             // 3. 按照 PLC 标准标签顺序循环生成 XML
    //             // 顺序通常为: inputVars -> outputVars -> inOutVars -> localVars -> externalVars
    //             const scopeOrder = ['inputVars', 'outputVars', 'inOutVars', 'localVars', 'externalVars', 'globalVars'];

    //             scopeOrder.forEach(scopeTag => {
    //                 const group = groupedVars[scopeTag];
    //                 if (group && group.length > 0) {
    //                     nodeXml += `${indent}  <${scopeTag}>\n`;
    //                     group.forEach((v: any) => {
    //                         const typeName = (v.type || 'INT').toUpperCase();
    //                         nodeXml += `${indent}    <variable name="${v.name}">\n`;
    //                         nodeXml += `${indent}      <type><${typeName}/></type>\n`;
    //                         // 如果有初始值，可以在这里扩展
    //                         if (v.initialValue) {
    //                             nodeXml += `${indent}      <initialValue><simpleValue value="${v.initialValue}"/></initialValue>\n`;
    //                         }
    //                         // 如果有文档，可以在这里扩展
    //                         if (v.documentation) {
    //                             nodeXml += `${indent}      <documentation><xhtml:p><![CDATA[${v.documentation}]]></xhtml:p></documentation>\n`;
    //                         }
    //                         nodeXml += `${indent}    </variable>\n`;
    //                     });
    //                     nodeXml += `${indent}  </${scopeTag}>\n`;
    //                 }
    //             });

    //             nodeXml += `${indent}</interface>\n`;
    //             break;

    //         case 'POUBody':
    //             const lang = item.metadata?.language || 'ST';
    //             const code = item.bodyText || item.metadata?.content || '';
    //             if (!code) console.warn(`${indent}  ⚠️ [Serialize] POUBody for ${item.id} is EMPTY!`);
    //             nodeXml += `${indent}<body>\n`;
    //             nodeXml += `${indent}  <${lang}>\n`;
    //             nodeXml += `${indent}    <xhtml:p><![CDATA[${code}]]></xhtml:p>\n`;
    //             nodeXml += `${indent}  </${lang}>\n`;
    //             nodeXml += `${indent}</body>\n`;
    //             break;

    //         case 'Resource':
    //             nodeXml += `${indent}<resource name="${item.name}">\n`;
    //             nodeXml += this.serializeChildren(item, depth + 1);
    //             // 这里可以根据需要手动添加期望结果中的 globalVars 桩代码
    //             nodeXml += `${indent}</resource>\n`;
    //             break;

    //         case 'Task':
              
    //             const prio = item.metadata?.priority ?? 0;
    //             const interval = item.metadata?.interval ?? 'T#20ms';
    //             nodeXml += `${indent}<task name="${item.name}" priority="${prio}" interval="${interval}">\n`;
    //             // 检查是否有 pouInstance 类型的子节点
    //             if (item.children) {
    //                 item.children.forEach(child => {
    //                     if (child.type === 'POUInstance' as any) {
    //                         nodeXml += `${indent}  <pouInstance name="${child.name}" typeName="${child.metadata?.typeName || 'program0'}"/>\n`;
    //                     }
    //                 });
    //             }
    //             nodeXml += `${indent}</task>\n`;
    //             break;
    //         case 'DataType':
    //             nodeXml += `${indent}<dataType name="${item.name}">\n`;
    //             nodeXml += `${indent}  <baseType><${(item.metadata?.baseType || 'INT').toUpperCase()}/></baseType>\n`;
    //             nodeXml += `${indent}</dataType>\n`;
    //             break;
    //         default:
    //             // 遇到文件夹等中间节点，直接跳过标签，继续处理子节点
    //             nodeXml += this.serializeChildren(item, depth);
    //             break;
    //     }

    //     return nodeXml;
    // }

    // private serializeChildren(item: PlcItem, depth: number): string {
    //     if (!item.children || item.children.length === 0) return '';
    //     return item.children.map(child => this.serializeNode(child, depth)).join('');
    // }

    /** 修改后的序列化入口 */
    getSerializedXml(): string {
        if (!this.rootItem) throw new Error('Root item is missing');
        const now = new Date().toISOString().split('.')[0];

        const resources = this.serializeByKind('Resource').trim();
        const projectGlobals = this.serializeProjectLevelGlobals().trim();
        
        // 查找顶层配置节点 (用于拿 Config 级别的全局变量)
        // const configFolder = this.rootItem.children?.find(c => c.type === 'Configurations');

        return `<?xml version='1.0' encoding='utf-8'?>
<project xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="http://www.plcopen.org/xml/tc6_0201">
  <fileHeader companyName="OpenSourceAI" productName="GeminiPLC" productVersion="1" creationDateTime="${now}"/>
  <contentHeader name="${this.rootItem.name || 'PLC_Project'}" modificationDateTime="${now}">
    <coordinateInfo><fbd><scaling x="0" y="0"/></fbd><ld><scaling x="0" y="0"/></ld><sfc><scaling x="0" y="0"/></sfc></coordinateInfo>
  </contentHeader>
  <types>
    <dataTypes>${this.serializeByKind('DataType')}</dataTypes>
    <pous>${this.serializeByKind('POU')}</pous>
  </types>
  <instances>
    <configurations>
      <configuration name="config">
        ${resources ? '\n        ' + resources : ''}
        ${projectGlobals ? '\n        ' + projectGlobals : ''}
      </configuration>
    </configurations>
  </instances>
</project>`;
    }

    private serializeProjectLevelGlobals(): string {
        const projectGlobals: any[] = [];

        // 逻辑：遍历整棵树，收集所有 GlobalVars，但排除掉在 Resource 节点下的变量
        const collectFilteredGlobals = (item: PlcItem, isInResource: boolean) => {
            const currentIsResource = isInResource || item.type === 'Resource';
            
            if (item.type === 'GlobalVars' && !isInResource) {
                // 如果找到了 GlobalVars，且当前路径不经过 Resource，记录它的变量
                if (item.metadata?.variables) {
                    projectGlobals.push(...item.metadata.variables);
                }
            }
            
            item.children?.forEach(child => collectFilteredGlobals(child, currentIsResource));
        };

        if (this.rootItem) {
            collectFilteredGlobals(this.rootItem, false);
        }

        if (projectGlobals.length === 0) return '';

        // 使用 ResourceTransformer 提供的纯净渲染方法
        return new ResourceTransformer().renderPureGlobalVars(projectGlobals, 4);
    }
    private serializeByKind(kind: string): string {
        const nodes: PlcItem[] = [];
        const collect = (item: PlcItem) => {
            if (item.type === kind) nodes.push(item);
            item.children?.forEach(collect);
        };
        if (this.rootItem) collect(this.rootItem);

        return nodes.map(node => {
            // 同样在这里确保调用时参数匹配
            const t = this.transformers.get(node.type);
            return t ? t.serialize(node, 4, (n, d) => this.serializeChildren(n, d)) : '';
        }).join('\n');
    }

    private serializeNode(item: PlcItem, depth: number): string {
        // 1. 如果是被“大节点”接管的子类型，直接跳过
        if (HANDLED_TYPES.includes(item.type as string)) {
            return '';
        }

        const transformer = this.transformers.get(item.type);
        if (transformer) {
            // 2. 传递 3 个参数，修复 TS(2554) 报错
            // 传入 (node, d) => this.serializeChildren(node, d) 作为第三个参数
            return transformer.serialize(item, depth, (node, d) => this.serializeChildren(node, d));
        }

        // 3. 默认递归处理文件夹等容器
        return this.serializeChildren(item, depth);
    }

    private serializeChildren(item: PlcItem, depth: number): string {
        if (!item.children) return '';
        return item.children.map(child => this.serializeNode(child, depth)).join('');
    }

    /** 在 PlcEntityManager 中添加 */
    async removeNode(nodeId: string): Promise<void> {
        const item = this.findItemById(nodeId);
        if (!item || item.type === 'Project') return; // 根节点不允许删除

        // 1. 递归查找父节点并从 children 中移除
        const parent = this.findParentOf(nodeId, this.rootItem);
        if (parent && parent.children) {
            parent.children = parent.children.filter(child => child.id !== nodeId);
        }

        // 2. 如果是 POU，尝试删除对应的物理文件
        if (item.type === 'POU') {
            const lang = item.metadata?.language || 'st';
            const fileName = `${item.name}.${lang.toLowerCase()}`;
            const rootUri = await this.getWorkspaceRoot();
            const fileUri = rootUri.resolve(fileName);
            
            if (await this.fileService.exists(fileUri)) {
                await this.fileService.delete(fileUri);
                console.log(`🗑️ [Manager] Physical file deleted: ${fileName}`);
            }
        }

        // 3. 标记脏数据并通知 TreeWidget 刷新
        this.dirty = true;
        if (this.rootItem) {
            this.onDataChangedEmitter.fire(this.rootItem);
        }
    }

    /** 辅助方法：查找父节点 */
    private findParentOf(childId: string, current: PlcItem | undefined): PlcItem | undefined {
        if (!current || !current.children) return undefined;
        if (current.children.some(c => c.id === childId)) return current;
        for (const child of current.children) {
            const found = this.findParentOf(childId, child);
            if (found) return found;
        }
        return undefined;
    }
    // 在你的 PlcEntityManager 或类似的管理器中
    async onXmlLoaded(xmlContent: string) {
        console.log('--- [Debug] onXmlLoaded Start ---');
        const { root, pouFiles } = this.xmlParser.parse(xmlContent);

        // 🔴 关键点：检查 root 里的变量是否已经存在
        const checkVars = (item: PlcItem) => {
            if (item.type === 'POUVariables') {
                console.log(`[Sync Check] Node ${item.id} has ${item.metadata?.variables?.length || 0} vars`);
            }
            item.children?.forEach(checkVars);
        };
        checkVars(root);

        await this.syncPouFilesToDisk(pouFiles);
        this.setRoot(root);
    }
    private async syncPouFilesToDisk(pouFiles: ParsedPouFile[]): Promise<void> {
        try {
            // 获取当前工程根目录
            const rootUri = await this.getWorkspaceRoot();

            for (const file of pouFiles) {
                // 构建 URI：例如 /path/to/workspace/function0.st
                const fileUri = rootUri.resolve(`${file.pouName}.${file.extension}`);
                
                // 转换内容为 Buffer
                const buffer = BinaryBuffer.fromString(file.content);

                // 使用 writeFile 如果文件存在会覆盖，不存在会创建
                // 这能保证磁盘内容与 XML 解析出来的内容实时一致
                await this.fileService.writeFile(fileUri, buffer);
                
                console.log(`✅ [Manager] 已同步文件到磁盘: ${file.pouName}.${file.extension}`);
            }
        } catch (e) {
            console.error(`❌ [Manager] 同步物理文件失败:`, e);
        }
    }

    // 状态管理
    get isDirty(): boolean { return this.dirty; }
    markClean(): void { this.dirty = false; }
}