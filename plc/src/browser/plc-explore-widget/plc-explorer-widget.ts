import { injectable, inject, postConstruct } from '@theia/core/shared/inversify';
import { BaseWidget, Message, SplitPanel, BoxLayout } from '@theia/core/lib/browser';
import { PlcTreeWidget } from '../plc-explorer/plc-tree-widget';
import { PlcDetailWidget } from '../plc-detail/plc-detail-widget';
import { PlcEntityManager } from '../plc-data/plc-entity-manager';

@injectable()
export class PlcExplorerEditorWidget extends BaseWidget {

    static readonly ID = 'plc-explorer-editor';
    static readonly LABEL = 'PLC Explorer';
    @inject(PlcEntityManager) protected readonly entityManager: PlcEntityManager;

    protected splitPanel: SplitPanel;

    @inject(PlcTreeWidget)
    protected readonly treeWidget: PlcTreeWidget;

    @inject(PlcDetailWidget)
    protected readonly detailWidget: PlcDetailWidget;

    @postConstruct()
    protected init(): void {
        this.id = PlcExplorerEditorWidget.ID;
        this.title.label = PlcExplorerEditorWidget.LABEL;
        this.title.closable = true;
        this.addClass('theia-plc-explorer'); // 用于 CSS 控制

        // 1. 创建布局管理器，这是让 Widget 不显示空白的关键
        this.layout = new BoxLayout({ direction: 'top-to-bottom', spacing: 0 });

        // 2. 初始化 SplitPanel
        this.splitPanel = new SplitPanel();
        this.splitPanel.orientation = 'horizontal';

        // 3. 将子 Widget 添加到 SplitPanel
        this.splitPanel.addWidget(this.treeWidget);
        this.splitPanel.addWidget(this.detailWidget);
        
        // 设置初始比例 (25% 树, 75% 详情)
        this.splitPanel.setRelativeSizes([1, 3]);

        // 4. 将 SplitPanel 放入总布局
        (this.layout as BoxLayout).addWidget(this.splitPanel);

        // 5. 监听树节点的选择变化
        this.treeWidget.model.onSelectionChanged(selection => {
            const selectedNode = selection[0];
            if (selectedNode) {
                // 调用右侧详情页的更新方法
            //    this.entityManager.setSelection(selection[0]);
            }
        });
    }

    protected onAfterAttach(msg: Message): void {
        super.onAfterAttach(msg);
        // 激活树组件，确保焦点
        this.treeWidget.activate();
    }
}