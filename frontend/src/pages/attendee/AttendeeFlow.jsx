import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { getParticipantToken } from '../../lib/participant.js';
import ContentView from './ContentView.jsx';
import Quiz from './Quiz.jsx';
import AttendeeForm from './AttendeeForm.jsx';
import SignatureStep from './SignatureStep.jsx';
import Success from './Success.jsx';
import Blocked from './Blocked.jsx';
import { Spinner } from '../../components/ui.jsx';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Check,
  ListChecks,
  MapPin,
  PenLine,
  ShieldCheck,
  UserRound,
} from 'lucide-react';

const STEPS = [
  { key: 'content', label: 'Contenido', icon: BookOpen },
  { key: 'quiz', label: 'Evaluación', icon: ListChecks },
  { key: 'form', label: 'Datos', icon: UserRound },
  { key: 'signature', label: 'Firma', icon: PenLine },
  { key: 'success', label: 'Listo', icon: Check },
];

export default function AttendeeFlow() {
  const { token } = useParams();
  const [session, setSession] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [step, setStep] = useState('loading');
  const [formData, setFormData] = useState({ nombre: '', cedula: '', cargo: '' });
  const [ultimoResultado, setUltimoResultado] = useState(null);

  const participantToken = token ? getParticipantToken(token) : null;

  const bootstrap = useCallback(async () => {
    try {
      const s = await api.getPublicSession(token);
      setSession(s);

      const me = await api.attendeeMe(token, participantToken);
      if (me.registered) {
        setStep('success');
        return;
      }

      const attemptsInfo = await api.quizAttempts(token, participantToken);
      if (attemptsInfo.bloqueado) {
        setStep('blocked');
        return;
      }
      if (attemptsInfo.aprobadoAlguna) {
        setStep('form');
        return;
      }

      const contentInfo = await api.contentStatus(token, participantToken);
      setStep(contentInfo.viewed ? 'quiz' : 'content');
    } catch (err) {
      setLoadError(err.message);
    }
  }, [token, participantToken]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  if (loadError) {
    return (
      <CenteredCard>
        <div className="mx-auto mb-3 h-14 w-14 rounded-2xl bg-rose-50 grid place-items-center">
          <AlertTriangle className="h-7 w-7 text-rose-500" />
        </div>
        <p className="font-bold text-slate-900">No pudimos abrir la capacitación</p>
        <p className="mt-1 text-sm text-rose-600">{loadError}</p>
      </CenteredCard>
    );
  }

  if (step === 'loading' || !session) {
    return (
      <CenteredCard>
        <Spinner className="h-8 w-8 text-brand-600" />
        <p className="mt-3 text-sm font-medium text-slate-500">Preparando tu capacitación…</p>
      </CenteredCard>
    );
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* En la pantalla de firma este encabezado se omite a propósito: le resta espacio
          vertical justo donde más se necesita (canvas + botones siempre visibles). En el
          resto de las pantallas del flujo se muestra completo. */}
      {step !== 'signature' && (
        <header className="relative overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 px-4 pb-16 pt-6 text-white">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-safety-500/25 blur-2xl" />
          <div className="relative mx-auto max-w-md">
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-100">
              <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-safety-400 to-safety-600 grid place-items-center">
                <ShieldCheck className="h-4 w-4 text-white" />
              </span>
              Capacitación SST
            </div>
            <h1 className="mt-3 text-xl font-extrabold leading-snug tracking-tight">
              {session.temasTratados || 'Capacitación'}
            </h1>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-brand-100">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {session.ciudad} · {session.lugar}
              </span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" /> {session.fecha}
              </span>
            </div>

            {stepIndex >= 0 && step !== 'blocked' && (
              <ol className="mt-5 flex items-center">
                {STEPS.map((s, i) => {
                  const Icon = s.icon;
                  const done = i < stepIndex || step === 'success';
                  const current = i === stepIndex && step !== 'success';
                  return (
                    <li key={s.key} className={`flex items-center ${i < STEPS.length - 1 ? 'flex-1' : ''}`}>
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={`h-9 w-9 rounded-full grid place-items-center transition ${
                            done
                              ? 'bg-emerald-400 text-white'
                              : current
                              ? 'bg-white text-brand-700 ring-4 ring-white/30'
                              : 'bg-white/15 text-brand-100'
                          }`}
                        >
                          {done ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" />}
                        </span>
                        <span className={`text-[10px] font-semibold ${current ? 'text-white' : 'text-brand-200'}`}>
                          {s.label}
                        </span>
                      </div>
                      {i < STEPS.length - 1 && (
                        <span className={`mx-1 mb-4 h-0.5 flex-1 rounded ${i < stepIndex ? 'bg-emerald-400' : 'bg-white/20'}`} />
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </header>
      )}

      <div className={`mx-auto max-w-md px-4 pb-8 ${step !== 'signature' ? '-mt-10' : 'pt-4'}`}>
        {/* Sin animación en la firma: un transform en un ancestro hace que la barra de botones
            "fixed" de SignatureStep quede pegada a esta tarjeta en vez de al fondo de la pantalla. */}
        <div className={`card p-5 ${step !== 'signature' ? 'animate-fade-up' : ''}`} key={step}>
          {step === 'content' && (
            <ContentView
              session={session}
              qrToken={token}
              participantToken={participantToken}
              onContinue={() => setStep('quiz')}
            />
          )}

          {step === 'quiz' && (
            <Quiz
              session={session}
              qrToken={token}
              participantToken={participantToken}
              onAprobado={(resultado) => {
                setUltimoResultado(resultado);
                setStep('form');
              }}
              onBloqueado={() => setStep('blocked')}
            />
          )}

          {step === 'form' && (
            <AttendeeForm
              initial={formData}
              onNext={(data) => {
                setFormData(data);
                setStep('signature');
              }}
            />
          )}

          {step === 'signature' && (
            <SignatureStep
              qrToken={token}
              participantToken={participantToken}
              formData={formData}
              onBack={() => setStep('form')}
              onSuccess={() => setStep('success')}
            />
          )}

          {step === 'success' && <Success resultado={ultimoResultado} />}
          {step === 'blocked' && <Blocked totalPreguntas={session.questions.length} />}
        </div>
      </div>
    </div>
  );
}

function CenteredCard({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-50 via-slate-50 to-safety-50 px-4">
      <div className="card p-8 max-w-sm w-full text-center flex flex-col items-center">{children}</div>
    </div>
  );
}
