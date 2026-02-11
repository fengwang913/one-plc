import { injectable } from '@theia/core/shared/inversify';
import { PlcItem } from '../plc-data/plc-xml-parser';
import { PlcTree, PlcTreeNode } from '../plc-data/plc-tree-protocol';

@injectable()
export class PlcTreeFactoryImpl implements PlcTree.NodeFactory {

    async createRootNodes(items: PlcItem[]): Promise<PlcTreeNode[]> {
        return Promise.all((items || []).map(item => this.createNode(item)));
    }

    async createNode(item: PlcItem, parent?: PlcTreeNode): Promise<PlcTreeNode> {
        // 数据预处理
        if (item.type === 'POU' && item.children) {
            for (const child of item.children) {
                if (child.type === 'POUVariables') {
                    child.metadata = { ...(child.metadata || {}), variables: item.metadata?.variables || [] };
                }
            }
        }

        const containerTypes = ['Project', 'POUs', 'POU', 'Resources', 'Resource', 'Tasks'];
        const isContainer = containerTypes.includes(item.type);

        const base = {
            id: item.id,
            name: item.name,
            parent: parent as any, 
            item: item,
            nodeType: item.type,
            selected: false,
        };

        if (isContainer) {
            const compositeNode: PlcTree.Composite = {
                ...base,
                // 🛠️ 默认展开所有容器，确保内容立即可见
                expanded: true, 
                children: [] 
            };
            
            if (item.children && item.children.length > 0) {
                compositeNode.children = await Promise.all(
                    item.children.map(child => this.createNode(child, compositeNode))
                );
            }
            return compositeNode;
        } else {
            // 返回 Leaf，Theia 渲染器看到没有 children 属性，就不会绘制箭头
            return base as PlcTree.Leaf;
        }
    }
}