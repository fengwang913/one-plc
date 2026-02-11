import { injectable } from '@theia/core/shared/inversify';
import { XMLParser, XMLBuilder } from 'fast-xml-parser';

/**
 * 业务模型类型定义
 */
// 在类外部或内部定义映射表
const XML_SCOPE_TO_UI_CATEGORY: Record<string, string> = {
    'localVars': 'Local',
    'inputVars': 'Input',
    'outputVars': 'Output',
    'inOutVars': 'InOut',
    'externalVars': 'External',
    'globalVars': 'Global'
};

export type PlcItemType = 
    | 'Project' | 'POUs' | 'POU' | 'POUVariables' | 'POUBody' 
    | 'Resources' | 'Resource' | 'Tasks' | 'Task' | 'POUInstance' 
    | 'DataTypes' | 'DataType' | 'GlobalVars'| 'Configurations';

export interface PlcItem {
    id: string;
    name: string;
    type: PlcItemType;
    children?: PlcItem[];
    bodyText?: string;
    metadata?: {
        variables?: any[];
        pouType?: 'program' | 'function' | 'functionBlock';
        language?: 'ST' | 'FBD' | 'LD';
        priority?: number;
        interval?: string;
        instances?: any[]; 
        baseType?: string;
        [key: string]: any;
    };
}

export interface ParsedPouFile {
    pouName: string;
    extension: string;
    content: string;
}

export interface ParseResult {
    root: PlcItem;
    pouFiles: ParsedPouFile[];
}

@injectable()
export class PlcXmlParser {
    private readonly xmlBuilder = new XMLBuilder({ 
        ignoreAttributes: false,
        format: true,
        suppressEmptyNode: true,
        cdataPropName: "__cdata"
    });

    public parse(xml: string): ParseResult {
        console.log('--- [DEBUG] PLC XML Parser Start ---');
        const parser = new XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: '',
            allowBooleanAttributes: true,
            cdataPropName: "__cdata"
        });

        const doc = parser.parse(xml);
        const project = doc?.project ?? {};
        const pouFiles: ParsedPouFile[] = [];

        // 根节点：读取 contentHeader 的 name
        const root: PlcItem = {
            id: 'root-project',
            name: project.contentHeader?.name ?? 'PLC Project',
            type: 'Project',
            children: []
        };

        console.log(`[DEBUG] Root Project Name: ${root.name}`);

        // 1. 解析 DataTypes (挂载到根)
        root.children!.push(this.parseDataTypes(project));

        // 2. 解析 POUs (挂载到根)
        root.children!.push(this.parsePous(project, pouFiles));

        // 3. 解析 Instances (这里处理 Resource 和 项目级 GlobalVars)
        this.processInstances(project, root);
        
        console.log('--- [DEBUG] PLC XML Parser Completed ---');
        return { root, pouFiles };
    }

    /**
     * 通用变量提取：处理不同层级的 globalVars 或 localVars
     */
    private extractVariables(parentNode: any, contextLabel: string): any[] {
        const variables: any[] = [];
        if (!parentNode) return variables;

        const sections = Object.keys(XML_SCOPE_TO_UI_CATEGORY); // ['localVars', 'globalVars', ...]
        
        sections.forEach(section => {
            const sectionData = parentNode[section];
            if (sectionData && sectionData.variable) {
                const vList = Array.isArray(sectionData.variable) ? sectionData.variable : [sectionData.variable];
                vList.forEach((v: any) => {
                    let typeName = 'INT'; 
                    if (v.type) {
                        typeName = Object.keys(v.type)[0] || 'INT';
                    }
                    
                    variables.push({ 
                        name: v.name, 
                        type: typeName, 
                        // 🌟 核心修改：将 XML 标签映射为 UI 分类
                        category: XML_SCOPE_TO_UI_CATEGORY[section] || 'Local',
                        // 保留原始 scope 以备不时之需（可选）
                        scope: section 
                    });
                });
            }
        });
        return variables;
    }

    /**
     * 解析数据类型
     */
    private parseDataTypes(project: any): PlcItem {
        const dtRaw = project?.types?.dataTypes?.dataType;
        const dtList = Array.isArray(dtRaw) ? dtRaw : (dtRaw ? [dtRaw] : []);
        console.log(`[DEBUG][DataType] Found ${dtList.length} types`);

        return {
            id: 'folder-datatypes',
            name: 'DataTypes',
            type: 'DataTypes',
            children: dtList.map((dt: any) => ({
                id: `dt:${dt.name}`,
                name: dt.name,
                type: 'DataType',
                metadata: { 
                    baseType: dt.baseType ? Object.keys(dt.baseType)[0] : 'UNKNOWN' 
                }
            }))
        };
    }

    /**
     * 解析 POU 文件夹
     */
    private parsePous(project: any, pouFiles: ParsedPouFile[]): PlcItem {
        const pousRaw = project?.types?.pous?.pou;
        const pouList = Array.isArray(pousRaw) ? pousRaw : (pousRaw ? [pousRaw] : []);
        console.log(`[DEBUG][POU] Found ${pouList.length} POUs`);

        const folder: PlcItem = { 
            id: 'folder-pous', 
            name: 'POUs', 
            type: 'POUs', 
            children: [] 
        };

        for (const p of pouList) {
            const vars = this.extractVariables(p.interface, `POU:${p.name}`);

            // 🌟 新增：提取返回类型 (通常针对 Function)
            const returnTypeRaw = p.interface?.returnType;
            const returnType = returnTypeRaw ? Object.keys(returnTypeRaw)[0] : '';
            // 🌟 新增：从 doc 或 interface 提取描述 (根据你的 XML 结构)
            const description = p.interface?.description || '';

            const lang = p.body?.FBD ? 'FBD' : (p.body?.LD ? 'LD' : 'ST');
            const content = this.extractPouContent(p, p.name, p.pouType, lang, pouFiles);

            // 深度克隆变量快照，防止引用污染
            const variableSnapshot = JSON.parse(JSON.stringify(vars));

             console.log(`[DEBUG][vars] Processing: ${vars}`);
             console.log(`[DEBUG][variableSnapshot] Processing: ${variableSnapshot}`);

            folder.children!.push({
                id: `pou:${p.name}`,
                name: p.name,
                type: 'POU',
                metadata: { pouType: p.pouType,
                            language: lang, 
                            variables: variableSnapshot,
                            returnType,   // 🌟 存入 POU 节点
                            description
                         },
                children: [
                    { 
                        id: `pou:${p.name}:vars`, 
                        name: 'Variables', 
                        type: 'POUVariables', 
                        metadata: { 
                            variables: variableSnapshot,
                            returnType,   // 🌟 存入 POU 节点
                            description
                         } 
                    },
                    { 
                        id: `pou:${p.name}:body`, 
                        name: 'Body', 
                        type: 'POUBody', 
                        bodyText: content,
                        metadata: { language: lang }
                    }
                ]
            });
        }
        return folder;
    }

    /**
     * 处理配置和资源（包括各级 GlobalVars 的位置分配）
     */
    private processInstances(project: any, root: PlcItem): void {
        const cfgRaw = project?.instances?.configurations?.configuration;
        const configList = Array.isArray(cfgRaw) ? cfgRaw : (cfgRaw ? [cfgRaw] : []);

        const resourcesFolder: PlcItem = { 
            id: 'folder-resources', 
            name: 'Resources', 
            type: 'Resources', 
            children: [] 
        };

        configList.forEach((config: any) => {
            console.log(`[DEBUG][Config] Processing: ${config.name}`);

            // 🌟 核心修改：处理 Resource 外部的 GlobalVars，直接挂载到 root.children
            const configGlobalVars = this.extractVariables(config, `ConfigScope:${config.name}`);
            if (configGlobalVars.length > 0) {
                console.log(`[DEBUG][ROOT LEVEL] Adding Project-level GlobalVars Node`);
                root.children!.push({
                    id: `globalvars:root:${config.name}`,
                    name: `GlobalVars (Project)`,
                    type: 'GlobalVars',
                    metadata: { variables: JSON.parse(JSON.stringify(configGlobalVars)) }
                });
            }

            // 处理 Resource
            const resRaw = config.resource;
            const resList = Array.isArray(resRaw) ? resRaw : (resRaw ? [resRaw] : []);

            resList.forEach((res: any) => {
                console.log(`  [DEBUG][Resource] Processing: ${res.name}`);
                const resNode: PlcItem = { 
                    id: `res:${res.name}`, 
                    name: res.name, 
                    type: 'Resource', 
                    children: [] 
                };

                // 处理 Resource 内部的 GlobalVars，挂载到 Resource 节点下
                const resourceGlobalVars = this.extractVariables(res, `ResourceScope:${res.name}`);
                if (resourceGlobalVars.length > 0) {
                    console.log(`  [DEBUG][RESOURCE LEVEL] Adding Resource GlobalVars to ${res.name}`);
                    resNode.children!.push({
                        id: `globalvars:res:${res.name}`,
                        name: 'GlobalVars',
                        type: 'GlobalVars',
                        metadata: { variables: JSON.parse(JSON.stringify(resourceGlobalVars)) }
                    });
                }

                // 处理 Tasks 和 pouInstance
                const tasksRaw = res.task;
                const taskList = Array.isArray(tasksRaw) ? tasksRaw : (tasksRaw ? [tasksRaw] : []);
                const tasksFolder: PlcItem = { id: `res:${res.name}:tasks`, name: 'Tasks', type: 'Tasks', children: [] };

                taskList.forEach((t: any) => {
                    const instRaw = t.pouInstance;
                    const instList = Array.isArray(instRaw) ? instRaw : (instRaw ? [instRaw] : []);
                    
                    // 创建 Task 节点
                    const taskNode: PlcItem = {
                        id: `task:${t.name}`,
                        name: t.name,
                        type: 'Task',
                        metadata: { 
                            priority: t.priority, 
                            interval: t.interval,
                            // 保留一份 metadata 作为备选，但这不是序列化主路径
                            instances: instList.map((ins: any) => ({ 
                                name: ins.name, 
                                typeName: ins.typeName 
                            }))
                        },
                        children: [] // 🌟 必须初始化 children
                    };

                    // 🌟 修复：将 pouInstance 转换为真正的 PlcItem 节点
                    instList.forEach((ins: any) => {
                        taskNode.children!.push({
                            id: `ins:${ins.name}`,
                            name: ins.name,
                            type: 'POUInstance',
                            metadata: {
                                typeName: ins.typeName // 序列化器会读取这个字段
                            }
                        });
                    });

                    tasksFolder.children!.push(taskNode);
                });

                resNode.children!.push(tasksFolder);
                resourcesFolder.children!.push(resNode);
            });
        });

        // 将 Resources 文件夹放入根节点
        root.children!.push(resourcesFolder);
    }

    private extractPouContent(p: any, name: string, type: string, lang: string, pouFiles: ParsedPouFile[]): string {
        let content = '';
        const body = p.body?.[lang];
        if (lang === 'ST') {
            const pTag = body?.['xhtml:p'];
            content = pTag?.__cdata || (typeof pTag === 'string' ? pTag : (body?.__cdata || ''));
        } else {
            content = this.xmlBuilder.build(body);
        }
        const trimmed = content.trim();
        pouFiles.push({ pouName: name, extension: lang.toLowerCase(), content: trimmed });
        return trimmed;
    }
}