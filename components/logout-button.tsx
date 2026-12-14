'use client'

import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { useRouter } from 'next/navigation'
import { Slot } from '@radix-ui/react-slot'

interface LogoutButtonProps {
  asChild?: boolean
  children?: React.ReactNode
}

export function LogoutButton({ asChild, children }: LogoutButtonProps) {
  const router = useRouter()

  const logout = async () => {
    const supabase = createClient()
    // signOut() (global scope) revokes the session on the Auth server, but
    // supabase-js only clears the local session cookies when that call
    // succeeds or returns 401/403/404. On a network or CSP failure the user
    // would stay logged in, so always fall back to clearing the local session.
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.error('Global sign-out failed, clearing local session:', error)
      await supabase.auth.signOut({ scope: 'local' })
    }
    router.push('/auth/login')
    // Drop cached server components rendered for the signed-in user.
    router.refresh()
  }

  if (asChild) {
    return (
      <Slot onClick={logout}>
        {children}
      </Slot>
    )
  }

  return <Button onClick={logout}>{children ?? 'Logout'}</Button>
}
