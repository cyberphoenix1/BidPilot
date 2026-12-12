import { redirect } from 'next/navigation'
import { requireUser } from '@/server/authz'

export default async function Dashboard() {
  const user = await requireUser()
  redirect(`/${user.role}`)
}