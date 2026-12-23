import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

interface CopyButtonProps {
  text: string
  label: string
  showLabel?: boolean
}

export function CopyButton({ text, label, showLabel = false }: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      toast.error('Copying is not available here. Select the text instead.')
    }
  }

  return (
    <Button
      type="button"
      variant={showLabel ? 'outline' : 'ghost'}
      size={showLabel ? 'default' : 'icon-sm'}
      aria-label={label}
      onClick={copy}
    >
      {copied ? <Check /> : <Copy />}
      {showLabel && (copied ? 'Copied' : label)}
    </Button>
  )
}
