import * as React from 'react';
import { injectable, inject, postConstruct } from '@theia/core/shared/inversify';
import { 
    TreeWidget, ApplicationShell, WidgetManager, TreeNode, 
    TreeProps, TreeModel, ContextMenuRenderer, SelectableTreeNode, TreeSelection, ExpandableTreeNode,
    OpenerService,open
} from '@theia/core/lib/browser';
import { PlcTreeModel } from './plc-tree-model';
import { PlcEntityManager } from '../plc-data/plc-entity-manager';
import { DisposableCollection, MenuPath } from '@theia/core';
import { PlcTreeNode } from '../plc-data/plc-tree-protocol';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { PlcXmlParser } from '../plc-data/plc-xml-parser';
// import { FileChangeType } from '@theia/filesystem/lib/common/files';


export const PLC_CONTEXT_MENU: MenuPath = ['ONE PLC:plc-context-menu'];

@injectable()
export class PlcTreeWidget extends TreeWidget {
    static readonly ID = 'one-plc:plc-view';
    static readonly LABEL = 'ONE PLC Explorer';
    
    protected readonly toCancelNodeExpansion = new DisposableCollection();
    
    @inject(PlcEntityManager) protected readonly entityManager: PlcEntityManager;
    @inject(ApplicationShell) protected readonly applicationShell: ApplicationShell;
    @inject(WidgetManager) protected readonly widgetManager: WidgetManager;
    @inject(PlcXmlParser) protected readonly parser: PlcXmlParser;
    @inject(WorkspaceService) protected readonly workspaceService: WorkspaceService;
    @inject(FileService) protected readonly fileService: FileService;
    @inject(OpenerService) protected readonly openerService: OpenerService;
    // @inject(ApplicationShell) protected readonly applicationShell: ApplicationShell;


    constructor(
        @inject(TreeProps) public override readonly props: TreeProps,
        @inject(TreeModel) public override readonly model: PlcTreeModel,
        @inject(ContextMenuRenderer) contextMenuRenderer: ContextMenuRenderer
    ) {
        super(props, model, contextMenuRenderer);
        this.id = PlcTreeWidget.ID;
        this.title.label = PlcTreeWidget.LABEL;
        this.title.closable = true;
        this.title.iconClass = 'fa fa-sitemap';
    }

    @postConstruct()
    protected override async init(): Promise<void> {
        super.init();

        // 监听文件保存
        // ✅ 修复 1: 使用正确的事件名称 onDidRunOperation
        this.toCancelNodeExpansion.push(
            this.fileService.onDidFilesChange(event => {
                // event 是 FileChangesEvent 类型
                // 使用 event.getUpdated() 获取所有被更新（保存）的文件
                const updates = event.getUpdated();

                for (const change of updates) {
                    const ext = change.resource.path.ext.toLowerCase();
                    
                    // 过滤 PLC 相关文件
                    if (['.st', '.fbd', '.ld'].includes(ext)) {
                        console.group(`%c[PLC Watcher] 检测到文件更新: ${change.resource.path.base}`, 'color: #4CAF50');
                        console.log('URI:', change.resource.toString());
                        console.log('ChangeType:', 'UPDATED');
                        
                        // 异步读取内容
                        this.fileService.read(change.resource).then(content => {
                            console.log(`内容已同步，新长度: ${content.value.length}`);
                            console.groupEnd();
                        }).catch(err => {
                            console.error('读取失败:', err);
                            console.groupEnd();
                        });
                    }
                }
            })
        );
        
        await this.importInitialData();

        this.model.onSelectionChanged(selection => {
            const node = selection[0];
            this.entityManager.setSelection(PlcTreeNode.is(node) ? node : undefined);
        });

        // 3. 数据变更响应逻辑
        this.entityManager.onDataChanged(async (item) => {
            console.group(`🔔 [TreeWidget] Data Sync Started`);
            const start = performance.now();

            // 执行模型刷新 (Model 内部会进行 Full Rebuild)
            await this.model.refresh();

            // ✨ 修复：类型安全的节点展开逻辑
            const pousNode = this.model.getNode('folder-pous');
            if (pousNode && ExpandableTreeNode.is(pousNode)) {
                await this.model.expandNode(pousNode);
                console.log('✅ [TreeWidget] POUs folder auto-expanded');
            }

            console.log(`[TreeWidget] Refresh finished in ${(performance.now() - start).toFixed(2)}ms`);
            console.log('Source Root Name:', item.name);
            console.groupEnd();
        });
    }

    private async importInitialData(): Promise<void> {
        try {
            const workspaceRoot = this.workspaceService.workspace;
            if (workspaceRoot) {
                // 1. 寻找 plc.xml 文件
                const xmlUri = workspaceRoot.resource.resolve('plc.xml');
                
                if (await this.fileService.exists(xmlUri)) {
                    // 2. 读取 XML 内容
                    const content = await this.fileService.read(xmlUri);
                    
                    console.info('📂 [TreeWidget] Found plc.xml, starting deep initialization...');

                    /** * 🛠️ 关键修复：
                     * 不再直接 setRoot，而是调用 manager 的新方法。
                     * 该方法内部会：解析 XML -> 提取代码 -> 写入物理文件 (.st/.fbd/.ld) -> 最后 setRoot。
                     */
                    await this.entityManager.onXmlLoaded(content.value);
                    
                    console.info('✅ [TreeWidget] XML and Physical files synchronized.');
                } else {
                    console.warn('⚠️ [TreeWidget] plc.xml not found in workspace root.');
                }
            }
        } catch (error) {
            console.error('❌ [TreeWidget] Deep Init Failed:', error);
        }
    }

    protected override async handleDblClickEvent(node: TreeNode | undefined, event: React.MouseEvent): Promise<void> {
        if (!node) { return; }

        // 在你的新架构中，数据在 node.item 中
        const plcNode = node as PlcTreeNode;
        const item = plcNode.item;

        if (!item) {
            console.warn('Node has no associated PLC item');
            return;
        }

        try {
            if (item.type === 'POUBody') {

                const parentNode = plcNode.parent as PlcTreeNode;
                const parentItem = parentNode?.item;

                const pouName = parentItem?.name || item.metadata?.pouName;

                const lang = item.metadata?.language || parentItem?.metadata?.language;

                console.log(`[DblClick] Attempting to open POUBody. Name: ${pouName}, Lang: ${lang}`);

                if (pouName && lang) {
                    const ext = String(lang).toLowerCase();
                    const workspaceRoot = await this.workspaceService.workspace?.resource;
                    
                    if (workspaceRoot) {
                        const targetUri = workspaceRoot.resolve(`${pouName}.${ext}`);
                        console.info('🚀 Opening file:', targetUri.toString());
                        console.info('打开语言文件：', targetUri.toString());
                        
                        // 使用 Theia 的 OpenerService 打开
                        await open(this.openerService, targetUri);
                        return; // 成功打开文件，直接返回
                    }
                } else {
                    console.warn('Missing info for opening file:', { pouName, lang });
                }
            }

        } catch (e) {
            console.error('handleDblClickEvent Error:', e);
        }
    }


    protected override handleContextMenuEvent(node: TreeNode | undefined, event: React.MouseEvent<HTMLElement>): void {
        if (SelectableTreeNode.is(node)) {
            if (!this.props.multiSelect || !node.selected) {
                this.model.addSelection({ node, type: TreeSelection.SelectionType.DEFAULT });
            }
            this.focusService.setFocus(node);
            const { x, y } = event.nativeEvent;
            this.contextMenuRenderer.render({
                menuPath: PLC_CONTEXT_MENU,
                anchor: { x, y },
                args: [node],
                context: event.currentTarget 
            });
        }
        event.stopPropagation();
        event.preventDefault();
    }
}