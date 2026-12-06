import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronRight, ChevronDown, Plus, Pencil, Trash2, FolderOpen, Folder } from 'lucide-react';

export default function CategoriaTree({ categorias, onEdit, onDelete, onAddSub }) {
  const [expandedIds, setExpandedIds] = useState(new Set());

  const toggleExpand = (id) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Build tree: top-level = no parent_id
  const roots = categorias
    .filter(c => !c.parent_id)
    .sort((a, b) => a.nome.localeCompare(b.nome));
  
  const getChildren = (parentId) => categorias
    .filter(c => c.parent_id === parentId)
    .sort((a, b) => a.nome.localeCompare(b.nome));

  if (categorias.length === 0) {
    return (
      <div className="text-center py-16 text-slate-400">
        Nenhuma categoria encontrada.
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {roots.map(cat => (
        <CategoryNode
          key={cat.id}
          category={cat}
          getChildren={getChildren}
          expandedIds={expandedIds}
          toggleExpand={toggleExpand}
          onEdit={onEdit}
          onDelete={onDelete}
          onAddSub={onAddSub}
          level={0}
        />
      ))}
    </div>
  );
}

function CategoryNode({ category, getChildren, expandedIds, toggleExpand, onEdit, onDelete, onAddSub, level }) {
  const children = getChildren(category.id);
  const hasChildren = children.length > 0;
  const isExpanded = expandedIds.has(category.id);
  const [hovered, setHovered] = useState(false);

  return (
    <div>
      <div
        className={`flex items-center gap-2 px-3 py-2.5 rounded-lg transition-colors group cursor-pointer ${
          level === 0 ? 'bg-white border border-slate-200 hover:border-slate-300 hover:shadow-sm' : 'hover:bg-slate-50 ml-6 border-l-2 border-slate-200'
        }`}
        style={{ paddingLeft: level === 0 ? 12 : 12 + level * 4 }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => hasChildren && toggleExpand(category.id)}
      >
        {/* Expand/collapse icon */}
        <button
          className={`w-5 h-5 flex items-center justify-center rounded transition-colors ${
            hasChildren ? 'text-slate-500 hover:text-slate-700 hover:bg-slate-100' : 'text-transparent'
          }`}
          onClick={(e) => { e.stopPropagation(); if (hasChildren) toggleExpand(category.id); }}
        >
          {hasChildren ? (
            isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
          ) : null}
        </button>

        {/* Icon */}
        {level === 0 ? (
          isExpanded && hasChildren ? (
            <FolderOpen className="w-4 h-4 text-brand" />
          ) : (
            <Folder className="w-4 h-4 text-brand" />
          )
        ) : (
          <div className="w-1.5 h-1.5 rounded-full bg-slate-400 ml-1 mr-0.5" />
        )}

        {/* Name */}
        <span className={`flex-1 text-sm ${level === 0 ? 'font-semibold text-slate-800' : 'text-slate-600'}`}>
          {category.nome}
        </span>

        {/* Child count */}
        {hasChildren && (
          <span className="text-xs text-slate-400 mr-1">{children.length} sub</span>
        )}

        {/* Actions - visible on hover */}
        <div className={`flex items-center gap-0.5 transition-opacity ${hovered ? 'opacity-100' : 'opacity-0'}`}>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
            onClick={(e) => { e.stopPropagation(); onAddSub(category); }}
            title="Adicionar subcategoria"
          >
            <Plus className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-700"
            onClick={(e) => { e.stopPropagation(); onEdit(category); }}
            title="Editar"
          >
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
            onClick={(e) => { e.stopPropagation(); onDelete(category); }}
            title="Excluir"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Children */}
      {hasChildren && isExpanded && (
        <div className="mt-0.5 space-y-0.5">
          {children.map(child => (
            <CategoryNode
              key={child.id}
              category={child}
              getChildren={getChildren}
              expandedIds={expandedIds}
              toggleExpand={toggleExpand}
              onEdit={onEdit}
              onDelete={onDelete}
              onAddSub={onAddSub}
              level={level + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}