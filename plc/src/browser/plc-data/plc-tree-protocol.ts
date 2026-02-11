import { CompositeTreeNode, ExpandableTreeNode, SelectableTreeNode } from '@theia/core/lib/browser';
import { PlcItem as InternalPlcItem } from './plc-xml-parser';

export namespace PlcTree {
    export type PlcItem = InternalPlcItem;

    export interface BaseNode extends SelectableTreeNode {
        item: PlcItem;
        nodeType: string;
    }

    /** 容器节点：必须包含 children 和 expanded */
    export interface Composite extends BaseNode, CompositeTreeNode, ExpandableTreeNode {
        children: Node[];
        expanded: boolean; // 👈 必须有
    }

    /** 叶子节点：绝不能有 children 属性 */
    export interface Leaf extends BaseNode { }

    export type Node = Composite | Leaf;

    export const NodeFactory = Symbol('PlcTreeNodeFactory');
    export interface NodeFactory {
        createNode(item: PlcItem, parent?: Node): Promise<Node>;
        createRootNodes(items: PlcItem[]): Promise<Node[]>;
    }
}

export type PlcTreeNode = PlcTree.Node;
export const PlcTreeNode = {
    is(node: any): node is PlcTreeNode {
        return !!node && 'item' in node && 'nodeType' in node;
    }
};