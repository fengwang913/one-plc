import { bindContributionProvider } from '@theia/core';
import { bindViewContribution, createTreeContainer, LabelProviderContribution, WidgetFactory } from '@theia/core/lib/browser';
import { Container, ContainerModule, interfaces } from '@theia/core/shared/inversify';
import { TreeviewExampleDecorationService, TreeviewExampleDecorator } from './decorator/treeview-example-decoration-service';
import { TreeviewExampleDemoDecorator } from './decorator/treeview-example-demo-decorator';
import { PlcLabelProvider } from './plc-explorer/plc-label-provider';
import { PlcTreeModel } from './plc-explorer/plc-tree-model';
import { PlcTreeImpl } from './plc-explorer/plc-tree';
import { PLC_CONTEXT_MENU, PlcTreeWidget } from './plc-explorer/plc-tree-widget';
import { PlcDetailWidget } from './plc-detail/plc-detail-widget';
import { PlcExplorerEditorWidget } from './plc-explore-widget/plc-explorer-widget';
import { PlcExplorerContribution } from './plc-explore-widget/plc-explorer-contribution';
import { PlcTreeFactoryImpl } from './plc-explorer/plc-tree-factory';
import { PlcEntityManager } from './plc-data/plc-entity-manager';
import { PlcTree } from './plc-data/plc-tree-protocol'; // 必须导入协议以获取 NodeFactory Symbol
import { PlcXmlParser } from './plc-data/plc-xml-parser';
// import { CommonCommands } from '@theia/core/lib/browser';

/**
 * Frontend contribution bindings.
 */
export default new ContainerModule(bind => {
    // 1. 全局单例：数据管理器。它需要跨容器共享（树和属性面板都要用）
    bind(PlcEntityManager).toSelf().inSingletonScope();

    bind(PlcXmlParser).toSelf().inSingletonScope();
    // 2. 视图贡献
    bindViewContribution(bind, PlcExplorerContribution);

    // 3. 详情面板 Widget 绑定 (全局)
    bind(PlcDetailWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: PlcDetailWidget.ID,
        createWidget: () => ctx.container.get(PlcDetailWidget)
    })).inSingletonScope();

    // 4. 树 Widget 绑定：使用特定的子容器 (createPlcExplorerContainer)
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: PlcTreeWidget.ID,
        createWidget: () => createPlcExplorerContainer(ctx.container).getAsync(PlcTreeWidget)
    })).inSingletonScope();

    // 5. 标签提供者 (负责图标和文字渲染)
    bind(LabelProviderContribution).to(PlcLabelProvider).inSingletonScope();

    // 6. 装饰器相关 (保持原样)
    bind(TreeviewExampleDemoDecorator).toSelf().inSingletonScope();
    bind(TreeviewExampleDecorator).toService(TreeviewExampleDemoDecorator);
});

/**
 * 创建 PLC 浏览器专用的隔离容器
 */
function createPlcExplorerContainer(parent: interfaces.Container): Container {
    const child = createTreeContainer(parent, {
        tree: PlcTreeImpl,
        model: PlcTreeModel,
        widget: PlcTreeWidget,
        props: {
            contextMenuPath: PLC_CONTEXT_MENU
        },
        decoratorService: TreeviewExampleDecorationService,
    });

    /** * ✅ 核心修复：
     * 必须将协议中定义的 Symbol (PlcTree.NodeFactory) 绑定到具体实现 (PlcTreeFactoryImpl)
     * 否则 Model 在注入时会找不到 Symbol(PlcTreeNodeFactory)
     */
    child.bind(PlcTree.NodeFactory).to(PlcTreeFactoryImpl).inSingletonScope();
    
    // 如果你某些地方直接用了类名注入，也可以保留这行，但关键是上面的 Symbol 绑定
    child.bind(PlcTreeFactoryImpl).toSelf().inSingletonScope();

    // 绑定装饰器提供者
    bindContributionProvider(child, TreeviewExampleDecorator);

    // 绑定其他在该视图上下文内的 Widget
    child.bind(PlcExplorerEditorWidget).toSelf().inSingletonScope();

    return child;
}