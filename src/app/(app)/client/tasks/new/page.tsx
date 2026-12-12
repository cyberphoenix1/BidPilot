import { requireRole } from '@/server/authz'
import { TaskWizard } from '@/components/TaskWizard'

export default async function NewTaskPage() {
  await requireRole('client')
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Create task</h1>
      <TaskWizard />
    </div>
  )
}