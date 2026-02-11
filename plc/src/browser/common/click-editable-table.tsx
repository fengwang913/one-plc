/********************************************************************************
 * Copyright (c) 2025 EclipseSource and others.
 *
 * This program and the accompanying materials are made available under the
 * terms of the Eclipse Public License v. 2.0 which is available at
 * http://www.eclipse.org/legal/epl-2.0.
 *
 * This Source Code may also be made available under the following Secondary
 * Licenses when the conditions for such availability set forth in the Eclipse
 * Public License v. 2.0 are satisfied: GNU General Public License, version 2
 * with the GNU Classpath Exception which is available at
 * https://www.gnu.org/software/classpath/license.html.
 *
 * SPDX-License-Identifier: EPL-2.0 OR GPL-2.0 WITH Classpath-exception-2.0
 ********************************************************************************/

// src/common/ClickEditableTable.tsx
import * as React from 'react';
import { Table, Input, Select, Button } from 'antd';
import type { ColumnType } from 'antd/es/table';
import { DeleteOutlined } from '@ant-design/icons';

// 限制T的key只能是string类型（避免symbol等非字符串索引）
export interface EditableColumn<T extends Record<string, any>> {
  title: string;
  dataIndex: keyof T & string; // 确保dataIndex是字符串类型的key
  width?: string | number;
  editorType: 'input' | 'select';
  options?: { label: string; value: string }[]; // select专用选项
}

export interface ClickEditableTableProps<T extends Record<string, any>> {
  columns: EditableColumn<T>[];
  dataSource: T[];
  setDataSource: (data: T[]) => void;
  rowKey: keyof T & string; // 行key必须是字符串类型
  onDelete?: (record: T) => void;
}

export function ClickEditableTable<T extends Record<string, any>>({
  columns,
  dataSource,
  setDataSource,
  rowKey,
  onDelete
}: ClickEditableTableProps<T>) {
  // 编辑状态管理：{ [rowKey]: { [dataIndex]: 当前值 } }
  const [editingState, setEditingState] = React.useState<Record<string, Record<string, string>>>({});
  // 当前编辑的单元格：[rowKey, dataIndex]
  // eslint-disable-next-line no-null/no-null
  const [currentEditing, setCurrentEditing] = React.useState<[string, keyof T & string] | null>(null);

  // 点击单元格开始编辑
  const handleCellClick = (record: T, dataIndex: keyof T & string) => {
    const key = record[rowKey] as string;
    if (!editingState[key]) {
      setEditingState(prev => ({
        ...prev,
        [key]: { [dataIndex]: (record[dataIndex] as string) || '' }
      }));
    }
    setCurrentEditing([key, dataIndex]);
  };

  // 编辑值变化
  const handleValueChange = (
    record: T,
    dataIndex: keyof T & string,
    value: string
  ) => {
    const key = record[rowKey] as string;
    setEditingState(prev => ({
      ...prev,
      [key]: { ...prev[key], [dataIndex]: value }
    }));
  };

  // 失去焦点保存
  const handleBlur = (record: T, dataIndex: keyof T & string) => {
    const key = record[rowKey] as string;
    const newValue = editingState[key]?.[dataIndex] || (record[dataIndex] as string);
    
    const newData = dataSource.map(item => 
      item[rowKey] === key ? { ...item, [dataIndex]: newValue } : item
    );
    setDataSource(newData);
    // eslint-disable-next-line no-null/no-null
    setCurrentEditing(null);
  };

  // 渲染单元格
  const renderCell = (record: T, dataIndex: keyof T & string) => {
    const key = record[rowKey] as string;
    const isEditing = currentEditing?.[0] === key && currentEditing?.[1] === dataIndex;
    const column = columns.find(col => col.dataIndex === dataIndex)!;

    if (isEditing) {
      if (column.editorType === 'input') {
        return (
          <Input
            value={editingState[key]?.[dataIndex] || (record[dataIndex] as string)}
            onChange={(e:any) => handleValueChange(record, dataIndex, e.target.value)}
            onBlur={() => handleBlur(record, dataIndex)}
            autoFocus
            style={{ margin: '-5px 0', width: '100%' }}
          />
        );
      } else {
        return (
          <Select
            value={editingState[key]?.[dataIndex] || (record[dataIndex] as string)}
            options={column.options}
            onChange={(value) => handleValueChange(record, dataIndex, value)}
            onBlur={() => handleBlur(record, dataIndex)}
            style={{ margin: '-5px 0', width: '100%' }}
            autoFocus
          />
        );
      }
    }
    return <span>{(record[dataIndex] as string) || '-'}</span>;
  };

  // 构造Ant Design列配置（关键：显式声明ColumnType<T>类型）
  const antColumns: ColumnType<T>[] = columns.map(col => ({
    title: col.title,
    dataIndex: col.dataIndex,
    width: col.width,
    onCell: (record: T) => ({
      onClick: () => handleCellClick(record, col.dataIndex)
    }),
    render: (_: string, record: T) => renderCell(record, col.dataIndex)
  })) as ColumnType<T>[];

  // 添加操作列（删除按钮）
  antColumns.push({
    title: '操作',
    width: '80px',
    render: (_: any, record: T) => (
      <Button
        type="text"
        icon={<DeleteOutlined />}
        danger
        onClick={() => onDelete?.(record)}
      />
    )
  } as ColumnType<T>);

  return (
    <Table
      columns={antColumns}
      dataSource={dataSource}
      rowKey={rowKey}
      bordered
      pagination={false}
      style={{ width: '100%' }}
    />
  );
}