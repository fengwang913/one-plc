import * as React from 'react';
import { injectable, postConstruct, inject } from '@theia/core/shared/inversify';
import { AlertMessage } from '@theia/core/lib/browser/widgets/alert-message';
import { ReactWidget } from '@theia/core/lib/browser/widgets/react-widget';
import { Emitter, MessageService } from '@theia/core';
import { Message, TreeNode } from '@theia/core/lib/browser';
import { PlcEntityManager } from '../plc-data/plc-entity-manager';
import { PlcTreeNode } from '../plc-data/plc-tree-protocol';
import { TaskView } from '../plc-views/task-view';
import { Saveable, SaveableSource } from '@theia/core/lib/browser';
// import { PouInfoView } from '../plc-views/POU/pou-info-view';
import { POUVariablesView } from '../plc-views/POU/pou-variables-view';
import { GlobalVariablesView } from '../plc-views/global-variables-view';
import { Card } from 'antd';
// import { PouInfoView } from '../plc-views/POU/pou-info-view';

@injectable()
export class PlcDetailWidget extends ReactWidget implements SaveableSource{

    static readonly ID = 'plc-detail:widget';
    static readonly LABEL = 'PLC 节点详情';
    protected readonly dirtyEmitter = new Emitter<void>();
    protected readonly contentChangedEmitter = new Emitter<void>();
    readonly saveable: Saveable;

   
    // 使用状态来存储当前选中的节点
    protected selectedNode: TreeNode | undefined;
    @inject(PlcEntityManager) protected readonly entityManager: PlcEntityManager;

    @inject(MessageService)
    protected readonly messageService!: MessageService;

    @postConstruct()
    protected init(): void {
        this.id = PlcDetailWidget.ID;
        // this.title.label = PlcDetailWidget.LABEL;
        // this.title.caption = PlcDetailWidget.LABEL;
        this.updateTitle();
        this.title.closable = true;
        this.title.iconClass = 'fa fa-window-maximize';

        (this as any).saveable = {
            save: () => this.doSave(),
            // 关键：必须链接到对应的 Emitter
            onDirtyChanged: this.dirtyEmitter.event,
            onContentChanged: this.contentChangedEmitter.event,
            get dirty() { return (this as any)._dirty || false; },
            set dirty(value: boolean) { (this as any)._dirty = value; }
        };

        this.entityManager.onSelectionChanged(node => {
            // 1. 如果选中了 Body，我们不仅要 return，还要确保不更新 selectedNode
            if (node?.nodeType === 'POUBody' || (PlcTreeNode.is(node) && node.item.type === 'POUBody')) {
                console.log('🚫 [DetailWidget] Ignoring POUBody selection to prevent flicker');
                return; 
            }

            // 2. 只有真正改变了有效节点，才触发更新
            if (this.selectedNode?.id !== node?.id) {
                console.log(`%c[DETAIL-VIEW] Node Selection Changed: ${node?.id}`, 'color: #3498db; font-weight: bold');
                this.selectedNode = node;
                this.updateTitle();
                this.update(); 
            }
        });

        // 监听数据变化
        this.entityManager.onDataChanged(() => {
            console.log('[DETAIL-VIEW] Manager Data Changed, forcing render');
            this.update(); // 强制 React 重新渲染，这样 get isDirty() 就会返回 true
        });
    }

    /**
     * 由 TreeViewExampleWidget 调用，更新选中的节点并触发重新渲染
     */
    public updateContent(node: TreeNode): void {
        this.selectedNode = node;
        // 触发 React 重新渲染
        this.update();
    }

    protected updateTitle(): void {
        const node = this.selectedNode as PlcTreeNode;
        if (node && node.item) {
            // 例如显示: "详情: Task1"
            this.title.label = `${node.item.name}`;
            this.title.caption = `PLC 节点详情: ${node.item.name}`;
        } else {
            this.title.label = PlcDetailWidget.LABEL;
            this.title.caption = PlcDetailWidget.LABEL;
        }
    }

    protected render(): React.ReactNode {
        const node = this.selectedNode as PlcTreeNode;
        const isDirty = this.entityManager.isDirty;
        
        if (!node || !node.item) {
            return (
                <div style={{ padding: '20px' }}>
                    <AlertMessage type='INFO' header="未选择节点" />
                    <p>请在左侧 PLC Explorer 中选择一个具体元素。</p>
                </div>
            );
        }

        // console.log("========NODE-=====",node); 
        // console.log("=======render=isDirty-=====",isDirty);
        const type = node.nodeType || node.item.type;
        console.group(`[DETAIL-VIEW] Rendering Node: ${node.item.id}`);
        console.log("Node Type:", type);
        console.log("Metadata:", node.item.metadata);
        console.log("Is Dirty:", isDirty);
        console.groupEnd();

        const viewKey = `${node.item.id}-${isDirty ? 'dirty' : 'clean'}`;

        switch (type) {
            case 'Project':
                return (
                    <GlobalVariablesView 
                        node={node}
                        key={viewKey} // viewKey 确保切换节点时重新加载状态
                        onChange={(updates: any) => this.handleUpdate(node.item.id, updates)} 
                    />
                );

            case 'GlobalVars':
                // 全局变量视图 - 逻辑上与 POUVariablesView 非常接近，因为都是处理变量数组
                console.log(`[DETAIL-VIEW] Displaying Global Variables for: ${node.item.name}`);
                return (
                    <GlobalVariablesView 
                        node={node}
                        key={viewKey} // viewKey 确保切换节点时重新加载状态
                        onChange={(updates: any) => this.handleUpdate(node.item.id, updates)} 
                    />
                );
            case 'Task': 
                // 确保这里传给 TaskView 的 node 是完整的
                return <TaskView 
                    node={node}
                    key={viewKey}
                    onChange={(updates: any) => this.handleUpdate(node.item.id, updates)} />;
            case 'POUVariables': 
                // 确保这里传给 TaskView 的 node 是完整的
                return <POUVariablesView 
                    node={node}
                    key={viewKey}
                    onChange={(updates: any) => this.handleUpdate(node.item.id, updates)} />;
            case 'DataType':
                return (
                    <div style={{ padding: '20px' }} key={viewKey}>
                    <Card title="数据类型 (Data Types)">
                        <p>当前项目定义了 {(node.item.children?.length) || 0} 个自定义数据类型。</p>
                        <ul>
                            {node.item.children?.map(child => (
                                <li key={child.id}>{child.name}</li>
                            ))}
                        </ul>
                    </Card>
                </div>
                );
            // ... 其他 case
            default:
                return (
                    <div style={{ padding: '20px' }}>
                        <AlertMessage type="WARNING" header="未知或未实现的节点类型" />
                        <p>节点类型: <strong>{type}</strong></p>
                        <pre style={{ background: '#222', color: '#ccc', padding: '10px' }}>
                            {JSON.stringify(node.item.metadata, null, 2)}
                        </pre>
                    </div>
                );
        }
    }

    private handleUpdate(id: string, updates: any) {
        console.group(`%c[DETAIL-VIEW] UI Update Triggered: ${id}`, 'color: #27ae60; font-weight: bold');
        console.log("Update Payload:", updates);
        
        // 执行更新
        this.entityManager.updateItem(id, updates);
        
        if (this.selectedNode) {
            const oldName = this.selectedNode.name;
            this.selectedNode = {
                ...this.selectedNode,
                name: updates.name || this.selectedNode.name,
                item: { ...(this.selectedNode as any).item, ...updates }
            } as any;
            console.log(`2. Widget SelectedNode updated: ${oldName} -> ${this.selectedNode?.name}`);
        }

        console.log("3. Is Widget Dirty now?", (this.saveable as any).dirty);
        console.groupEnd();
        
        this.update(); 
    }

    // private renderBusinessView(node: PlcTreeNode): React.ReactNode {
    //     const item = node.item;

    //     // 定义统一的数据修改回调
    //     const handleUpdate = (updates: any) => {
    //         this.entityManager.updateItem(item.id, updates);
    //         this.messageService.info(`已更新 ${item.name} 的配置`);
    //         this.update(); // 刷新详情页 UI
    //     };

    //     switch (item.type) {
    //         case 'Task':
    //             return <TaskView node={node} onChange={handleUpdate} />;
    //         case 'POU':
    //             return <PouInfoView node={node} />;
    //         case 'Resource':
    //             // return <ResourceInfoView item={item} />
    //             return <div>这里渲染 Resource 详情</div>;
    //         default:
    //             return (
    //                 <div style={{ marginTop: '20px' }}>
    //                     <p>该类型 ({item.type}) 暂无专用编辑视图。</p>
    //                     <pre>{JSON.stringify(item.metadata, null, 2)}</pre>
    //                 </div>
    //             );
    //     }
    // }
    protected displayMessage(): void {
        if (this.selectedNode) {
            this.messageService.info(`已成功获取节点: ${this.selectedNode.name}`);
        }
    }

    protected onActivateRequest(msg: Message): void {
        super.onActivateRequest(msg);
        // 自动聚焦面板
        this.node.focus();
    }

    async doSave(): Promise<void> {
        console.log('[DetailWidget] Starting doSave...');
        try {
            // 调用管理器的物理保存
            await this.entityManager.saveToDisk();
            
            console.log('PLC 文件已保存至磁盘');
            
            (this.saveable as any).dirty = false;
            this.dirtyEmitter.fire();
            } catch (e) {
                this.messageService.error('保存失败: ' + e);
            }
    }

    handleDataChange = (newMetadata: any) => {
        console.log('🌉 [2. DetailWidget] Forwarding metadata to Manager:', newMetadata);
        if (this.selectedNode) {
            this.entityManager.updateNodeMetadata(this.selectedNode.id, newMetadata);
        }
    };
    
}