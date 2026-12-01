// Author: Kishore Kumar
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, CheckCircle2, Fingerprint, KeyRound, Mail, Rocket, Smartphone, User } from 'lucide-react'
import { authApi } from '../api'
import { errorMessage } from '../api/client'
import { useAuthStore } from '../store/authStore'
import { BrandPanel } from '../components/layout'
import { Field, Modal, Spinner, TotpTimer } from '../components/ui'
import { JobConstellation } from '../components/ui/JobConstellation'
import type { SignupResponse } from '../types'
import { isMobileDevice } from '../utils/device'
import { passkeyError, passkeyPreferred, passkeysApi, platformPasskeyAvailable } from '../utils/passkeys'

const GMAIL_RE = /^[^\s@]+@gmail\.com$/i
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const STEPS = ['Register', 'Scan QR', 'Done']

function IconInput({ icon: Icon, className = '', ...props }: { icon: typeof Mail } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <Icon aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
      <input {...props} className={`input h-11 pl-10 ${className}`} />
    </div>
  )
}

function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [touched, setTouched] = useState(false)
  return (
    <div>
      <IconInput
        icon={KeyRound}
        className={value ? 'font-mono tracking-[0.35em]' : ''}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        onFocus={() => setTouched(true)}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder="6-digit code"
        aria-label="6-digit authenticator code"
        aria-describedby="otp-hint"
      />
      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-gray-500">
        <span id="otp-hint">Open Google Authenticator / Authy for your 6-digit code.</span>
        {touched && <TotpTimer />}
      </div>
    </div>
  )
}

function CardHead({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6 flex flex-col items-center text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-300 text-gray-950"><Rocket className="h-7 w-7" /></span>
      <h1 className="text-2xl font-bold tracking-tight text-gray-100">{title}</h1>
      <p className="mt-1 text-sm text-gray-400">{subtitle}</p>
    </div>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-bg relative flex flex-col overflow-hidden">
      <JobConstellation className="pointer-events-none absolute inset-0 h-full w-full opacity-90" />
      <Link to="/" aria-label="JobPilot home" className="auth-logo absolute z-20 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-300 text-gray-950"><Rocket className="h-5 w-5" /></span>
        <span className="text-lg font-bold text-gray-100">JobPilot</span>
      </Link>
      <div className="auth-layout relative z-10 flex-1">
        <div className="hidden min-w-0 self-stretch lg:block">
          <BrandPanel />
        </div>
        <div className="auth-form-panel relative z-10 min-w-0 animate-fade-up">
          <div className="auth-card card p-6 sm:p-8">{children}</div>
        </div>
      </div>
    </div>
  )
}

const ErrorBox = ({ msg }: { msg: string }) =>
  msg ? <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-300">{msg}</div> : null

export function LoginPage() {
  const nav = useNavigate()
  const loc = useLocation()
  const setUser = useAuthStore((s) => s.setUser)
  const state = loc.state as { from?: string; justActivated?: boolean } | null
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deviceAvailable, setDeviceAvailable] = useState(false)
  const [deviceMode, setDeviceMode] = useState(false)
  const [deviceHelpOpen, setDeviceHelpOpen] = useState(false)
  useEffect(() => {
    let active = true
    platformPasskeyAvailable().then((available) => {
      if (active) {
        setDeviceAvailable(available)
        try { setDeviceMode(!state?.justActivated && available && passkeyPreferred()) } catch { setError('Browser storage is blocked. You can still sign in using your authenticator.') }
      }
    }).catch((e) => { if (active) setError(passkeyError(e)) })
    return () => { active = false }
  }, [state?.justActivated])
  const emailErr = email && !EMAIL_RE.test(email.trim()) ? 'Enter a valid email address' : ''
  const valid = EMAIL_RE.test(email.trim()) && otp.length === 6

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    setError('')
    if (!valid) return
    setBusy(true)
    try {
      const res = await authApi.login({ email: email.trim(), otp })
      setUser(res.user)
      nav(state?.justActivated ? '/onboarding' : state?.from || '/dashboard', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setOtp('')
    } finally {
      setBusy(false)
    }
  }

  const signInWithDevice = async () => {
    setBusy(true)
    setError('')
    try {
      const session = await passkeysApi.login()
      setUser(session.user)
      nav(state?.from || '/dashboard', { replace: true })
    } catch (e) {
      setError(passkeyError(e))
      setDeviceHelpOpen(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <CardHead title="JobPilot" subtitle="Sign in to your account" />
      {deviceMode && <p className="-mt-3 mb-4 text-center text-sm text-gray-400">Use the passkey you enabled in Settings &gt; Security.</p>}
      {deviceMode ? (
        <div className="space-y-5">
          <ErrorBox msg={error} />
          <button type="button" className="btn-primary w-full py-3" disabled={busy} onClick={() => void signInWithDevice()}>{busy ? <Spinner /> : <Fingerprint className="h-5 w-5" />}Sign in with device</button>
          <p className="text-xs text-gray-500">Use your fingerprint, face recognition or screen lock. Enable device sign-in in Settings &gt; Security first.</p>
        </div>
      ) : <form onSubmit={submit} noValidate className="space-y-5">
        {state?.justActivated && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300">Account activated — sign in to get started.</div>}
        <ErrorBox msg={error} />
        <Field label="Gmail address" error={emailErr}>
          <IconInput icon={Mail} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" />
        </Field>
        <Field label="Authenticator OTP"><OtpInput value={otp} onChange={setOtp} /></Field>
        <button className="btn-primary h-12 w-full text-base" disabled={busy || !valid}>{busy && <Spinner />}Sign In</button>
      </form>}
      {deviceAvailable && <button type="button" className="mt-4 w-full text-center text-xs font-medium text-brand-400 hover:text-brand-300 disabled:opacity-40" disabled={busy} onClick={() => { setDeviceMode((value) => !value); setError('') }}>{deviceMode ? 'Use authenticator code instead' : 'Use device sign-in instead'}</button>}
      <p className="mt-6 text-center text-sm text-gray-400">
        Don't have an account? <Link to="/signup" className="font-semibold text-brand-400 hover:text-brand-300">Sign up</Link>
      </p>
      <Modal open={deviceHelpOpen} title="Need help with device sign-in?" onClose={() => setDeviceHelpOpen(false)}>
        <div className="space-y-4 text-sm leading-relaxed text-gray-300">
          <ErrorBox msg={error} />
          <p>Your browser may not have a matching JobPilot passkey, or device verification may have been cancelled. A phone screen lock alone does not create a JobPilot passkey.</p>
          <h3 className="font-semibold text-gray-100">Create a passkey on this device</h3>
          <ol className="list-outside list-decimal space-y-2 pl-5">
            <li>Sign in using your email and a fresh Authenticator code.</li>
            <li>Open <strong>Settings &gt; Security &gt; Biometric &amp; device sign-in</strong>.</li>
            <li>Enter a device name and a fresh Authenticator code, then tap <strong>Enable device sign-in</strong>.</li>
            <li>Approve your phone or computer&apos;s Create/Save passkey prompt using fingerprint, Face ID or screen lock.</li>
            <li>Next time, choose <strong>Sign in with device</strong>. Your device decides which verification methods are available.</li>
          </ol>
          <p className="text-xs text-gray-400">Set up the passkey on this site: <strong className="break-all text-gray-200">{window.location.hostname}</strong>. Passkeys created on localhost or another domain do not automatically work here. If you already enrolled, check that the passkey is available in your device&apos;s password manager.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn-primary flex-1" onClick={() => { setDeviceHelpOpen(false); setDeviceMode(false); setError('') }}>Use authenticator code</button>
            <button type="button" className="btn-secondary" onClick={() => setDeviceHelpOpen(false)}>Got it</button>
          </div>
        </div>
      </Modal>
    </Shell>
  )
}

export function SignupPage() {
  const nav = useNavigate()
  const mobile = isMobileDevice()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [name, setName] = useState('')
  const [dob, setDob] = useState('')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [setup, setSetup] = useState<SignupResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const today = new Date().toISOString().split('T')[0]
  const nameErr = name && name.trim().length < 2 ? 'Enter your full name' : ''
  const dobErr = dob && dob >= today ? 'Date of birth must be in the past' : ''
  const emailErr = email && !GMAIL_RE.test(email.trim()) ? 'Only @gmail.com addresses can sign up' : ''
  const formValid = name.trim().length >= 2 && !!dob && dob < today && GMAIL_RE.test(email.trim())

  const register = async (ev: FormEvent) => {
    ev.preventDefault()
    setError('')
    if (!formValid) return
    setBusy(true)
    try {
      setSetup(await authApi.signup({ full_name: name.trim(), date_of_birth: dob, email: email.trim() }))
      setStep(2)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const activate = async (ev: FormEvent) => {
    ev.preventDefault()
    setError('')
    if (otp.length !== 6) return
    setBusy(true)
    try {
      await authApi.activate({ email: email.trim(), otp })
      setStep(3)
    } catch (err) {
      setError(errorMessage(err))
      setOtp('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <CardHead title="Create Account" subtitle="JobPilot" />
      <ol aria-label="Account setup progress" className="mb-6 flex items-center justify-center gap-2 text-xs">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={step === i + 1 ? 'step' : undefined} className="flex items-center gap-2">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${step > i + 1 ? 'bg-emerald-500 text-white' : step === i + 1 ? 'bg-brand-300 text-gray-950' : 'bg-gray-700 text-gray-400'}`}>{step > i + 1 ? '✓' : i + 1}</span>
            <span className={`font-semibold ${step === i + 1 ? 'text-gray-100' : 'text-gray-500'}`}>{label}</span>
            {i < STEPS.length - 1 && <span aria-hidden="true" className={`mx-1 h-px w-8 ${step > i + 1 ? 'bg-emerald-500' : 'bg-gray-700'}`} />}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <form onSubmit={register} noValidate className="space-y-5">
          <ErrorBox msg={error} />
          <Field label="Full Name" error={nameErr}>
            <IconInput icon={User} autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Kishore Kumar" />
            <p className="mt-1 text-right text-[11px] text-gray-500">{name.length}/100</p>
          </Field>
          <Field label="Gmail address" error={emailErr}>
            <IconInput icon={Mail} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" />
          </Field>
          <Field label="Date of Birth" error={dobErr}>
            <IconInput icon={CalendarDays} type="date" max={today} value={dob} onChange={(e) => setDob(e.target.value)} />
          </Field>
          <button className="btn-primary h-12 w-full text-base" disabled={busy || !formValid}>{busy && <Spinner />}Register</button>
        </form>
      )}

      {step === 2 && setup && (
        <form onSubmit={activate} noValidate className="space-y-5">
          <ErrorBox msg={error} />
          <div className="rounded-2xl border border-gray-800 bg-gray-800/50 p-4 text-center">
            <p className="mb-3 text-sm font-semibold text-gray-200">{mobile ? 'Add JobPilot to your authenticator' : 'Scan this QR with your phone\'s authenticator app'}</p>
            <img src={setup.qr_code} alt="Authenticator QR code" className="mx-auto h-48 w-48 rounded-lg bg-gray-900 p-2" />
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-gray-400"><Smartphone className="h-3.5 w-3.5" />Google Authenticator, Microsoft Authenticator, Authy…</p>
            {mobile && (
              <>
                <a href={setup.otpauth_url} className="btn-primary mt-4 w-full"><Smartphone className="h-4 w-4 shrink-0" />Open in Authenticator</a>
                <p className="mt-2 text-xs text-gray-400">Open a compatible installed authenticator, then return here and enter its 6-digit code. Or scan the QR from another device.</p>
              </>
            )}
          </div>
          <Field label="Authenticator OTP"><OtpInput value={otp} onChange={setOtp} /></Field>
          <button className="btn-primary h-12 w-full text-base" disabled={busy || otp.length !== 6}>{busy && <Spinner />}Activate account</button>
          <button type="button" className="btn-ghost w-full" onClick={() => { setStep(1); setOtp(''); setError('') }}>Back</button>
        </form>
      )}

      {step === 3 && (
        <div className="space-y-5 py-4 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500"><CheckCircle2 className="h-9 w-9" /></div>
          <div>
            <p className="text-xl font-bold">Account activated!</p>
            <p className="mt-1 text-sm text-gray-400">Your account is ready. Sign in with a code from your authenticator app.</p>
          </div>
          <button className="btn-primary w-full py-3" onClick={() => nav('/login', { state: { justActivated: true } })}>Go to sign in</button>
        </div>
      )}

      {step < 3 && (
        <p className="mt-6 text-center text-sm text-gray-400">
          Already have an account? <Link to="/login" className="font-semibold text-brand-400 hover:text-brand-300">Sign in</Link>
        </p>
      )}
    </Shell>
  )
}
