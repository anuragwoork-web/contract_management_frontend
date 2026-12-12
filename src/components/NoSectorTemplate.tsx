import { Link } from 'react-router-dom'
import { LayoutTemplate } from 'lucide-react'
import { EmptyState } from '@/components/ui'
import { usePermission } from '@/store/auth'

/**
 * What a tab shows when the project's sector has no template behind it.
 *
 * This is not an error and must not read like one. The application was built
 * for railway contracts, and a highway or a building project is simply
 * waiting for someone to author its documents, obligations or checklist — so
 * the screen names the sector, says what is missing, and for an administrator
 * offers the one link that fixes it.
 */
export default function NoSectorTemplate({
  kind, sector,
}: {
  /** What is missing, in the words on the tab. */
  kind: 'document structure' | 'obligation templates' | 'drawing checklist'
  sector?: string | null
}) {
  const { can } = usePermission()
  const where = sector ? `the ${sector} sector` : "this project's sector"

  return (
    <div className="card">
      <EmptyState
        icon={<LayoutTemplate className="w-6 h-6" />}
        title={`No ${kind} for ${sector ?? 'this sector'}`}
        description={
          `Nothing is set up for ${where} yet. Once a template is created, `
          + `every new project in ${where} is built from it — and this one can `
          + `be brought up to it too.`
        }
        action={can('template.manage') ? (
          <Link to="/admin/templates" className="btn-primary">
            Set up templates
          </Link>
        ) : (
          <p className="text-xs text-ink-subtle">
            An administrator sets this up under Administration · Templates.
          </p>
        )}
      />
    </div>
  )
}
