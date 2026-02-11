import { injectable, inject, postConstruct } from '@theia/core/shared/inversify';
import { TreeModelImpl, CompositeTreeNode } from '@theia/core/lib/browser';
import { PlcTree } from '../plc-data/plc-tree-protocol';
import { PlcEntityManager } from '../plc-data/plc-entity-manager';

export const ROOT_NODE_ID = 'plc-explorer-root';

@injectable()
export class PlcTreeModel extends TreeModelImpl {
    @inject(PlcTree.NodeFactory) protected readonly nodeFactory: PlcTree.NodeFactory;
    @inject(PlcEntityManager) protected readonly entityManager: PlcEntityManager;

    @postConstruct()
    protected init(): void {
        this.entityManager.onDataChanged(async () => {
            // 💡 只有当 rootItem 真正存在时才刷新
            if (this.entityManager.getRoot()) {
                await this.refresh();
            }
        });
    }

    /**
     * 修正后的 refresh
     */
    override async refresh(): Promise<CompositeTreeNode | undefined> {
        const rootItem = this.entityManager.getRoot(); 
        if (!rootItem) {
            return super.refresh();
        }

        try {
            // 1. 生成节点，不要手动改 ID
            const newRootNode = await this.nodeFactory.createNode(rootItem);

            // 桩点 6：打印最终的树深度快照（仅打印关键分支）
            const findPou = (node: any): any => {
                if (node.nodeType === 'POU') return node;
                return node.children?.map(findPou).find((n: any) => n);
            }

            const samplePou = findPou(newRootNode);
            console.log(`[Model Final Check] Root is set. Sample POU "${samplePou?.name}" has children:`, samplePou?.children);
            
            // 2. 正确做法：直接赋值给 root。
            // Theia 的 TreeModel 会自动处理这个 root 及其 children
            this.root = newRootNode;
            
            // 3. 强制通知 UI 整个模型已更换
            this.onChangedEmitter.fire(); 
            
            return newRootNode as CompositeTreeNode;
        } catch (error) {
            console.error('❌ [TreeModel] Rebuild failed:', error);
            return undefined;
        }
    }

    // 初始加载建议直接调用一次 refresh
    async initModel(): Promise<void> {
        await this.refresh();
    }
}