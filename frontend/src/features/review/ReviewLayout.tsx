import type { ReactNode } from 'react'
import PageHeader from '../../components/PageHeader'

// The workspace shell already carries navigation and sign out; this only sets the page heading.
export default function ReviewLayout({ title, subtitle, actions, back, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; back?: { to: string; label: string }; children: ReactNode }) {
  return (
    <>
      <PageHeader title={title} description={subtitle} actions={actions} back={back} />
      {children}
    </>
  )
}
