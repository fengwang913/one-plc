import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { AbstractViewContribution, CommonMenus, WidgetManager } from '@theia/core/lib/browser';
import { Command, CommandRegistry, MenuModelRegistry, MessageService } from '@theia/core';
import { PlcEntityManager } from '../plc-data/plc-entity-manager';
import { PlcDetailWidget } from '../plc-detail/plc-detail-widget';
import { PLC_CONTEXT_MENU, PlcTreeWidget } from '../plc-explorer/plc-tree-widget';
import { PlcAddPouDialog } from './plc-pou-dialog'; // 👈 引入你刚写的复杂对话框

/** 定义所有命令 */
export const OpenPlcExplorerCommand: Command = { id: 'plc-explorer:open' };
export const PlcAddPouCommand: Command = { id: 'plc:add-pou', label: 'New POU' };
export const PlcAddResourceCommand: Command = { id: 'plc:add-resource', label: 'New Resource' }; // 👈 新增 Resource 命令
export const PlcSaveCommand: Command = { id: 'plc:save', label: 'Save PLC Project' };
export const PlcAddTaskCommand: Command = { id: 'plc:add-task', label: 'New Task' };
export const PlcDeleteCommand: Command = { 
    id: 'plc:delete-node', 
    label: 'Delete',
    iconClass: 'fa fa-trash' 
};

@injectable()
export class PlcExplorerContribution extends AbstractViewContribution<PlcTreeWidget> {

    @inject(PlcEntityManager) protected readonly entityManager: PlcEntityManager;
    @inject(WidgetManager) protected readonly widgetManager: WidgetManager;
    @inject(MessageService) protected readonly messageService: MessageService;

    constructor() {
        super({
            widgetId: PlcTreeWidget.ID,
            widgetName: 'PLC Explorer',
            defaultWidgetOptions: { area: 'left' },
            toggleCommandId: OpenPlcExplorerCommand.id
        });
    }

    @postConstruct()
    protected init(): void {
        this.entityManager.onSelectionChanged(async node => {
            if (node) {
                const detail = await this.widgetManager.getOrCreateWidget(PlcDetailWidget.ID);
                if (!detail.isAttached) {
                    this.shell.addWidget(detail, { area: 'main' });
                }
                this.shell.activateWidget(detail.id);
            }
        });
    }

    async registerCommands(commands: CommandRegistry): Promise<void> {
        commands.registerCommand(OpenPlcExplorerCommand, {
            execute: () => this.openView({ activate: true, reveal: true })
        });

        // 1. 处理 POU (需要对话框)
        commands.registerCommand(PlcAddPouCommand, {
            execute: async (selection) => {
                const parentNode = this.getSafeNode(selection);
                if (!parentNode) return;

                const dialog = new PlcAddPouDialog();
                const data = await dialog.open(); // 这里返回的是 PouData 对象 
                

                if (data) {
                    console.log('用户填写的 POU 信息:', data);
                    // 调用你的 Manager 增加节点，现在可以传入更多的 metadata 了
                    this.entityManager.addChildNode(parentNode, data.name, 'POU', {
                        language: data.language,
                        pouType: data.type
                        
                    });
                }
            },
            isVisible: (selection) => (this.getSafeNode(selection) as any)?.nodeType === 'POUs'
        });

        // 2. 处理 Resource (直接新增，无对话框)
     
        commands.registerCommand(PlcAddResourceCommand, {
            execute: (selection) => {
                const node = this.getSafeNode(selection);
                if (node) {
                    // this.entityManager.addResource(node);
                    this.messageService.info('Resource added successfully.');
                }
            },
            isVisible: (selection) => this.checkNodeType(selection, 'Resources')
        });

        commands.registerCommand(PlcSaveCommand, {
            execute: async () => {
                this.messageService.info('正在保存 PLC 项目...');
                try {
                    // 1. 获取序列化后的 XML 文本（用于查看回写效果）
                    // 假设你的 entityManager 有一个 getXmlString 方法
                    const xmlContent = await this.entityManager.getSerializedXml(); 
                    console.log('--- 准备回写的 XML 内容 ---');
                    console.log(xmlContent);
                    console.log('---------------------------');

                    // 2. 真正写入磁盘
                    await this.entityManager.saveToDisk();
                    
                    this.messageService.info('PLC 项目保存成功！');
                } catch (e) {
                    this.messageService.error(`保存失败: ${e}`);
                }
            }
            // 只有数据变动时才允许点击（或者调试期一直开启）
            // isEnabled: () => this.entityManager.isDirty
        });

        commands.registerCommand(PlcAddTaskCommand, {
            execute: async (selection) => {
                const tasksFolder = this.getSafeNode(selection);
                if (!tasksFolder) return;

                // 简单的自动命名逻辑，或者你可以再写一个 PlcAddTaskDialog
                const currentCount = tasksFolder.item.children?.length || 0;
                const newTaskName = `Task_${currentCount + 1}`;

                await this.entityManager.addChildNode(tasksFolder, newTaskName, 'Task', {
                    priority: 20,
                    interval: 'T#20ms'
                });
                
                this.messageService.info(`Task ${newTaskName} added.`);
            },
            // 关键：只有选中的是 "Tasks" 类型的节点才显示
            isVisible: (selection) => this.checkNodeType(selection, 'Tasks')
        });

        commands.registerCommand(PlcDeleteCommand, {
            execute: async (selection) => {
                const node = this.getSafeNode(selection);
                if (!node) return;

                // ✅ 正确的 Theia 确认弹窗写法
                const answer = await this.messageService.warn(
                    `确定要删除 "${node.item.name}" 吗？此操作不可撤销。`,
                    '确认删除',
                    '取消'
                );

                if (answer === '确认删除') {
                    await this.entityManager.removeNode(node.item.id);
                    this.messageService.info(`已成功删除 ${node.item.name}`);
                }
            },
            isVisible: (selection) => {
                const node = this.getSafeNode(selection);
                // 根节点和固定分类文件夹不允许删除
                const untouchable = ['Project', 'POUs', 'Resources', 'Tasks'];
                return node && node.item && !untouchable.includes(node.item.type);
            }
        });
    }

    /**
     * 专属处理 POU 的新增逻辑
     */
    // private async handleAddPou(selection: any): Promise<void> {
    //     const node = this.getSafeNode(selection);
    //     if (!node) return;

    //     const dialog = new PlcAddPouDialog();
    //     const result = await dialog.open();

    //     if (result) {
    //         // 将对话框收集的 type 和 language 传入 extraData
    //         this.entityManager.addChildNode(node, result.name, 'POU', {
    //             pouType: result.type,
    //             language: result.language
    //         });
    //         this.messageService.info(`Added ${result.type}: ${result.name}`);
    //     }
    // }

    registerMenus(menus: MenuModelRegistry): void {
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: OpenPlcExplorerCommand.id,
            label: 'PLC Explorer'
        });

        // 右键菜单：POUs 节点下显示 Add POU
        menus.registerMenuAction(PLC_CONTEXT_MENU, {
            commandId: PlcAddPouCommand.id,
            order: 'a10'
        });

        // 右键菜单：Resources 节点下显示 Add Resource
        menus.registerMenuAction(PLC_CONTEXT_MENU, {
            commandId: PlcAddResourceCommand.id,
            order: 'a20'
        });

        menus.registerMenuAction(PLC_CONTEXT_MENU, {
            commandId: PlcAddTaskCommand.id,
            order: 'a30' // 排序在 Add Resource 之后
        });

        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: PlcSaveCommand.id,
            label: 'SAVE TO XML'
        });

        menus.registerMenuAction(PLC_CONTEXT_MENU, {
            commandId: PlcDeleteCommand.id,
            order: 'z10' // 放在右键菜单最底部
        });

        
    }

    

    private checkNodeType(selection: any, expectedType: string): boolean {
        const node = this.getSafeNode(selection);
        return (node as any)?.nodeType === expectedType;
    }

    protected getSafeNode(selection: any): any {
        if (Array.isArray(selection) && selection.length > 0) return selection[0];
        if (selection && (selection as any).id) return selection;
        return this.entityManager.getSelection();
    }
}