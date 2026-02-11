import { injectable, inject } from '@theia/core/shared/inversify';
import { CompositeTreeNode, TreeImpl, TreeNode } from '@theia/core/lib/browser';
import { PlcTreeNode, PlcTree } from '../plc-data/plc-tree-protocol';
import { ROOT_NODE_ID } from './plc-tree-model';

@injectable()
export class PlcTreeImpl extends TreeImpl {

    // 注入我们之前写的工厂，用于将数据转为节点
    @inject(PlcTree.NodeFactory)
    protected readonly nodeFactory: PlcTree.NodeFactory;

    /**
     * 当用户点击展开节点时，Theia 会调用此方法
     */
    override async resolveChildren(parent: CompositeTreeNode): Promise<TreeNode[]> {
        // 1. 处理根节点
        if (parent.id === ROOT_NODE_ID) {
            return [...parent.children];
        }

        // 2. 类型安全检查：确保它是我们的 PLC 节点
        if (!PlcTreeNode.is(parent)) {
            return [];
        }

        // 3. 性能优化：如果子节点已经加载过了，且数量没变，直接返回缓存
        // 这里的 parent.item.children 是我们的业务数据真理
        const businessChildren = parent.item.children ?? [];
        if (parent.children.length === businessChildren.length && parent.children.length > 0) {
            return [...parent.children];
        }

        /**
         * 4. 模拟异步加载/实际加载逻辑
         * 在这里你可以调用 fileService 读取文件，或者进行复杂的解析
         */
        // await wait(500); // 如果你想看到加载动画，可以保留一小段等待

        // 5. 核心：调用 Factory 将最新的业务数据转为 UI 节点
        const childNodes = await Promise.all(
            businessChildren.map(childItem => this.nodeFactory.createNode(childItem, parent))
        );

        return childNodes;
    }
}