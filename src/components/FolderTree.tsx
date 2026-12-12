import { useState } from 'react'
import clsx from 'clsx'
import { ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react'
import type { FolderNode } from '@/types'

function Node({
  node, depth, selectedId, onSelect,
}: {
  node: FolderNode; depth: number
  selectedId?: number | null; onSelect: (n: FolderNode) => void
}) {
  // Top-level folders start open so the hierarchy is visible at a glance.
  const [open, setOpen] = useState(depth === 0)
  const hasChildren = node.children.length > 0
  const selected = node.id === selectedId

  return (
    <div>
      <div
        className={clsx(
          'flex items-center gap-1.5 rounded-lg pr-2 cursor-pointer group',
          selected ? 'bg-brand-100 text-brand-900' : 'hover:bg-slate-100',
        )}
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
        onClick={() => onSelect(node)}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setOpen((v) => !v) }}
          className={clsx('p-1 rounded shrink-0', !hasChildren && 'invisible')}
          aria-label={open ? 'Collapse' : 'Expand'}
        >
          {open
            ? <ChevronDown className="w-3.5 h-3.5 text-ink-subtle" />
            : <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" />}
        </button>

        {open && hasChildren
          ? <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
          : <Folder className="w-4 h-4 text-amber-500 shrink-0" />}

        <span className={clsx('py-1.5 text-sm truncate flex-1',
                              selected && 'font-medium')}>
          {node.name}
        </span>

        {node.total_document_count > 0 && (
          <span className={clsx(
            'text-2xs px-1.5 rounded-full shrink-0',
            selected ? 'bg-brand-200 text-brand-800' : 'bg-slate-200 text-slate-600',
          )}>
            {node.total_document_count}
          </span>
        )}
      </div>

      {open && hasChildren && (
        <div>
          {node.children.map((child) => (
            <Node
              key={child.id} node={child} depth={depth + 1}
              selectedId={selectedId} onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function FolderTree({
  folders, selectedId, onSelect,
}: {
  folders: FolderNode[]
  selectedId?: number | null
  onSelect: (n: FolderNode | null) => void
}) {
  return (
    <div className="space-y-0.5">
      <div
        className={clsx(
          'flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer text-sm',
          selectedId == null
            ? 'bg-brand-100 text-brand-900 font-medium'
            : 'hover:bg-slate-100',
        )}
        onClick={() => onSelect(null)}
      >
        <Folder className="w-4 h-4 text-ink-subtle" />
        All documents
      </div>
      {folders.map((node) => (
        <Node
          key={node.id} node={node} depth={0}
          selectedId={selectedId} onSelect={onSelect}
        />
      ))}
    </div>
  )
}
