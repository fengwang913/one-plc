import { AbstractDialog, Dialog, DialogProps } from '@theia/core/lib/browser';
import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';

export interface PouData {
    name: string;
    type: 'Function' | 'Function Block' | 'Program';
    language: 'ST' | 'FBD' | 'LD';
}

export class PlcAddPouDialog extends AbstractDialog<PouData | undefined> {
    private name: string = 'New_POU';
    private type: PouData['type'] = 'Program';
    private language: PouData['language'] = 'ST';
    private reactRoot: Root | undefined;

    constructor() {
        // 1. 调用父类构造函数
        super({
            title: 'Add New POU',
            maxWidth: 450 // 源码支持 maxWidth 属性
        } as DialogProps);

        // 2. ✨ 根据源码，必须显式调用这两个方法来生成按钮
        this.appendCloseButton(Dialog.CANCEL); // 这里的 Dialog.CANCEL 是源码中定义的 nls 字符串
        this.appendAcceptButton(Dialog.OK);    // 这里的 Dialog.OK 是源码中定义的 nls 字符串
    }

    // 源码会自动调用 value 获取结果
    get value(): PouData | undefined {
        return this.name.trim() ? {
            name: this.name,
            type: this.type,
            language: this.language
        } : undefined;
    }

    protected render(): void {
        // 源码中 contentNode 已经创建并加入到了 DOM 树
        this.contentNode.style.minHeight = '150px';
    }

    protected onAfterAttach(msg: any): void {
        // 源码在 onAfterAttach 中绑定了按钮点击事件，所以必须调用 super
        super.onAfterAttach(msg);
        this.doReactRender();
    }

    private doReactRender(): void {
        if (!this.reactRoot) {
            this.reactRoot = createRoot(this.contentNode);
        }

        this.reactRoot.render(
            <div style={{ 
                padding: '20px', 
                display: 'flex', 
                flexDirection: 'column', 
                gap: '12px',
                color: 'var(--theia-ui-font-color1)' 
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>Name:</label>
                    <input 
                        className='theia-input' 
                        style={{ width: '250px' }}
                        defaultValue={this.name} 
                        onChange={e => {
                            this.name = e.target.value;
                            // 源码中有个 validate() 机制，如果需要实时更新 OK 按钮状态可以调用：
                            this.update(); 
                        }} 
                        autoFocus
                    />
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>Type:</label>
                    <select 
                        className='theia-select' 
                        style={{ width: '250px' }}
                        defaultValue={this.type} 
                        onChange={e => this.type = e.target.value as any}
                    >
                        <option value="Program">Program</option>
                        <option value="Function">Function</option>
                        <option value="Function Block">Function Block</option>
                    </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>Language:</label>
                    <select 
                        className='theia-select' 
                        style={{ width: '250px' }}
                        defaultValue={this.language} 
                        onChange={e => this.language = e.target.value as any}
                    >
                        <option value="ST">ST</option>
                        <option value="FBD">FBD</option>
                        <option value="LD">LD</option>
                    </select>
                </div>
            </div>
        );
    }

    protected onBeforeDetach(msg: any): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    // 可选：利用源码的 isValid 机制控制 OK 按钮是否禁用
    protected override isValid(value: PouData | undefined): boolean {
        return !!value && value.name.trim().length > 0;
    }
}