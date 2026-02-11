import * as React from '@theia/core/shared/react';
import { Card, Button, Space, Divider } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
// 确保路径指向你项目中 ClickEditableTable 的位置
import { ClickEditableTable, EditableColumn } from '../common/click-editable-table'; 

export const BaseTypes = [
    'BOOL', 'SINT', 'DINT', 'INT', 'LINT',
    'USINT', 'UINT', 'UDINT', 'ULINT',
    'BYTE', 'WORD', 'DWORD', 'LWORD',
    'REAL', 'LREAL', 'TIME', 'TOD', 'DT', 'DATE'
];

export const GlobalVariablesView = ({ node, onChange }: any) => {
    const item = node.item;
    
    // 1. 初始化数据源，确保每个变量都有唯一的 key 用于 ClickEditableTable
    const [dataSource, setDataSource] = React.useState<any[]>([]);

    const lastNodeId = React.useRef<string>("");

    React.useEffect(() => {
        const incomingVars = item.metadata?.variables || [];
        
        // 如果 ID 没变，不轻易覆盖本地正在编辑的状态
        if (lastNodeId.current === item.id) {
            if (incomingVars.length !== dataSource.length && incomingVars.length > 0) {
                // 处理变量带 key 的初始化
                const dataWithKeys = incomingVars.map((v: any, index: number) => ({
                    ...v,
                    key: v.key || `global_${item.id}_${index}_${Date.now()}`
                }));
                setDataSource(dataWithKeys);
            }
            return; 
        }

        // 切换节点，强制重载
        console.log('🔄 [GlobalVariablesView] Loading GlobalVars for:', item.id);
        const dataWithKeys = incomingVars.map((v: any, index: number) => ({
            ...v,
            key: v.key || `global_${item.id}_${index}_${Date.now()}`
        }));
        setDataSource(dataWithKeys);
        lastNodeId.current = item.id;
    }, [item.id, item.metadata?.variables]);

    // 2. 数据变更回调
    const handleDataChange = (newData: any[]) => {
        console.log('✍️ [Global-UI Change] Table edited, count:', newData.length);
        setDataSource(newData);
        // 延迟调用通知父级，确保 state 已更新
        setTimeout(() => {
            // 注意：这里由于是 GlobalVars，外层 metadata 结构可能略有不同
            // 我们保持和 POUVariablesView 类似的更新结构
            onChange?.({ metadata: { ...item.metadata, variables: newData } });
        }, 0);
    };

    // 3. 新增一行
    const addRow = () => {
        const newRow = {
            key: `global_${Date.now()}`,
            name: `Global_Var_${dataSource.length}`,
            category: 'Global', // 全局变量固定为 Global 
            type: 'BOOL',
            initialValue: '',
            options: '',
            documentation: ''
        };
        const nextData = [...dataSource, newRow];
        console.log('➕ [Global-UI] Adding row.');
        handleDataChange(nextData);
    };

    // 4. 定义列配置 (符合 ClickEditableTable 规范)
    const columns: EditableColumn<any>[] = [
        { 
            title: '变量名', 
            dataIndex: 'name', 
            width: '20%', 
            editorType: 'input' 
        },
        { 
            title: '类型', 
            dataIndex: 'type', 
            width: '20%', 
            editorType: 'select',
            options: BaseTypes.map(t => ({ label: t, value: t }))
        },
        { 
            title: '初始值', 
            dataIndex: 'initialValue', 
            width: '15%', 
            editorType: 'input' 
        },
        { 
            title: '选项', 
            dataIndex: 'options', 
            width: '15%', 
            editorType: 'input' 
        },
        { 
            title: '文档说明', 
            dataIndex: 'documentation', 
            width: '30%', 
            editorType: 'input' 
        }
    ];

    return (
        <div style={{ padding: '20px' }}>
            <Space orientation="vertical" size="middle" style={{ display: 'flex' }}>
                <Card title={`全局变量 - ${item.name}`}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        
                        {/* 顶部操作区 */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '18px', color: '#2c3e50' }}>变量列表</h3>
                            <Button type="primary" icon={<PlusOutlined />} onClick={addRow}>
                                新增全局变量
                            </Button>
                        </div>

                        <Divider style={{ margin: '12px 0' }} />

                        {/* 核心表格区 */}
                        <ClickEditableTable 
                            columns={columns} 
                            dataSource={dataSource} 
                            setDataSource={handleDataChange} 
                            rowKey="key" 
                            onDelete={(record) => {
                                const filteredData = dataSource.filter(d => d.key !== record.key);
                                handleDataChange(filteredData);
                            }}
                        />
                    </div>
                </Card>
            </Space>
        </div>
    );
};