import { useRef, type ClipboardEvent, type KeyboardEvent, type Ref } from 'react'

interface OtpInputProps {
  value: readonly string[]
  onChange: (digits: string[]) => void
  firstInputRef?: Ref<HTMLInputElement>
  labelledBy?: string
  error?: string
  disabled?: boolean
}

function setForwardedRef(
  ref: Ref<HTMLInputElement> | undefined,
  input: HTMLInputElement | null,
) {
  if (typeof ref === 'function') {
    ref(input)
  } else if (ref) {
    ref.current = input
  }
}

export function OtpInput({
  value,
  onChange,
  firstInputRef,
  labelledBy,
  error,
  disabled = false,
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  const fillDigits = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6).split('')
    const nextDigits = Array.from({ length: 6 }, (_, index) => digits[index] ?? '')
    onChange(nextDigits)
    inputRefs.current[Math.min(digits.length, 5)]?.focus()
  }

  const handleChange = (index: number, inputValue: string) => {
    const enteredDigits = inputValue.replace(/\D/g, '')
    if (enteredDigits.length > 1) {
      fillDigits(enteredDigits)
      return
    }

    const nextDigits = [...value]
    nextDigits[index] = enteredDigits
    onChange(nextDigits)
    if (enteredDigits && index < 5) inputRefs.current[index + 1]?.focus()
  }

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      inputRefs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault()
      inputRefs.current[index + 1]?.focus()
    } else if (event.key === 'Backspace' && !value[index] && index > 0) {
      event.preventDefault()
      const nextDigits = [...value]
      nextDigits[index - 1] = ''
      onChange(nextDigits)
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pastedDigits = event.clipboardData.getData('text').replace(/\D/g, '')
    if (!pastedDigits) return
    event.preventDefault()
    fillDigits(pastedDigits)
  }

  return (
    <div
      className={`otp-input-grid${error ? ' has-error' : ''}`}
      role="group"
      aria-label="Código de verificación de seis dígitos"
      aria-labelledby={labelledBy}
      aria-describedby={error ? 'recovery-code-error' : undefined}
    >
      {Array.from({ length: 6 }, (_, index) => (
        <input
          key={index}
          ref={(input) => {
            inputRefs.current[index] = input
            if (index === 0) setForwardedRef(firstInputRef, input)
          }}
          id={`recovery-code-${index}`}
          className="otp-input-cell"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          value={value[index] ?? ''}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          aria-label={`Dígito ${index + 1} de 6`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'recovery-code-error' : undefined}
          disabled={disabled}
        />
      ))}
    </div>
  )
}
