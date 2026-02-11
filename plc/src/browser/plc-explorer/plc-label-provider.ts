import { injectable } from '@theia/core/shared/inversify';
import { LabelProviderContribution } from '@theia/core/lib/browser';
import { PlcTreeNode } from '../plc-data/plc-tree-protocol'; // 刚才定义的统一 Node 接口

@injectable()
export class PlcLabelProvider implements LabelProviderContribution {

    /**
     * 只有当节点符合我们的 PlcTreeNode 定义时，才由这个 Provider 处理
     */
    canHandle(element: object): number {
        return PlcTreeNode.is(element) ? 100 : 0;
    }

    /**
     * 根据节点类型返回图标
     */
    getIconClass(node: PlcTreeNode): string {
        const type = node.item.type;
        const base = 'theia-tree-node-item-icon fa';
        switch (type) {
            case 'Project': return `${base} fa-cube`;
            case 'POUs': return `${base} fa-folder-open`;
            case 'POU': return `${base} fa-file-code-o`;
            case 'POUVariables': return `${base} fa-list`;
            case 'POUBody': return `${base} fa-terminal`;
            case 'Resource': return `${base} fa-microchip`;
            case 'Task': return `${base} fa-clock-o`;
            default: return `${base} fa-file-o`;
        }
    }

    /**
     * 返回节点显示的名称
     */
    getName(node: PlcTreeNode): string {
        return node.item.name || 'Unknown';
    }

    /**
     * 鼠标悬停显示的提示
     */
    getTooltip(node: PlcTreeNode): string {
        return `${node.item.type}: ${node.item.name}`;
    }
}