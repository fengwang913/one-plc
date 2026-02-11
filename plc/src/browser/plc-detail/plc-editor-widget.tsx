import { BaseWidget, WidgetManager } from '@theia/core/lib/browser';
import { injectable, inject, postConstruct } from '@theia/core/shared/inversify';
// import { EditorManage } from '@theia/editor/lib/browser';
// import { URI } from '@theia/core/lib/common';
import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { PlcEntityManager } from '../plc-data/plc-entity-manager';

@injectable()
export class PlcCombinedEditorWidget extends BaseWidget {
    static readonly ID = 'plc-combined-editor';
    static readonly LABEL = 'POU Editor';

    // @inject(EditorManager) protected readonly editorManager: EditorManager;
    @inject(PlcEntityManager) protected readonly entityManager: PlcEntityManager;
    @inject(WidgetManager) protected readonly widgetManager: WidgetManager;

    private reactRoot: Root | undefined;
    private topContainer: HTMLDivElement;
    private bottomContainer: HTMLDivElement;

    @postConstruct()
    protected init(): void {
        this.id = PlcCombinedEditorWidget.ID;
        // this.label = PlcCombinedEditorWidget.LABEL;
        // this.closable = true;

        this.node.style.display = 'flex';
        this.node.style.flexDirection = 'column';

        // 1. 上半部分：变量表容器
        this.topContainer = document.createElement('div');
        this.topContainer.style.height = '40%'; 
        this.topContainer.style.minHeight = '150px';
        this.topContainer.style.overflow = 'auto';
        this.topContainer.style.borderBottom = '2px solid var(--theia-divider-color)';

        // 2. 下半部分：代码编辑器挂载点
        this.bottomContainer = document.createElement('div');
        this.bottomContainer.style.flex = '1';
        this.bottomContainer.id = 'pou-monaco-container';

        this.node.appendChild(this.topContainer);
        this.node.appendChild(this.bottomContainer);
    }

    async setInput(pouId: string): Promise<void> {
        const item = this.entityManager.findItemById(pouId);
        if (!item) return;

        this.title.label = `POU: ${item.name}`;

        // 渲染 React 变量表
        this.renderVariables(item);

        // 渲染 Monaco 代码编辑器
        // await this.renderCodeEditor(item);
    }

    private renderVariables(item: any): void {
        if (!this.reactRoot) {
            this.reactRoot = createRoot(this.topContainer);
        }
        this.reactRoot.render(
            <div style={{ padding: '15px', color: 'var(--theia-ui-font-color1)' }}>
                <div style={{ marginBottom: '10px', fontWeight: 'bold' }}>Variable Configuration</div>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '1px solid gray' }}>
                            <th>Name</th><th>Type</th><th>Address</th>
                        </tr>
                    </thead>
                    <tbody>
                        {/* 假设你的数据结构中有 variables */}
                        {(item.variables || [{name: 'temp', type: 'INT'}]).map((v: any) => (
                            <tr key={v.name}>
                                <td>{v.name}</td><td>{v.type}</td><td>%IW0</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    }

    //  private async renderCodeEditor(item: any): Promise<void> {
    //     try {
    //         // const rootUri = await this.entityManager.getWorkspaceRoot();
    //         const fileName = `${item.name}.${item.metadata?.language?.toLowerCase() || 'st'}`;
    //         const fileUri = rootUri.resolve(fileName);

    //         // 1. 使用 open 而不是 getOrCreateEditor
    //         // mode: 'reveal' 确保如果已经打开了，就重用它
    //         const editorWidget = await this.editorManager.open(fileUri, {
    //             mode: 'reveal',
    //             // 关键点：我们不希望它在主编辑区乱跳，先拿到引用
    //         }) as EditorWidget;

    //         if (editorWidget) {
    //             // 2. 将编辑器从原来的 Parent 中脱离 (Theia 内部会处理)
    //             // 3. 挂载到我们的容器
    //             editorWidget.node.style.height = '100%';
    //             editorWidget.node.style.width = '100%';
    //             this.bottomContainer.appendChild(editorWidget.node);

    //             // 4. 强制刷新编辑器尺寸，否则会出现黑屏或错位
    //             setTimeout(() => {
    //                 if (editorWidget.editor) {
    //                     editorWidget.editor.refresh();
    //                 }
    //             }, 50);
    //         }
    //     } catch (error) {
    //         console.error('Failed to embed editor:', error);
    //     }
    // }
}