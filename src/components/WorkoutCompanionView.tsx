import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Dumbbell,
  Mic,
  MicOff,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { DICTIONARY } from '../lib/i18n';
import type {
  Exercise,
  ExerciseSetLog,
  Language,
  OverloadRecommendation,
  WorkoutProgram,
  WorkoutSession,
} from '../types/fitness';

interface WorkoutsOverviewPayload {
  programs: WorkoutProgram[];
  active_program: WorkoutProgram | null;
  active_session: WorkoutSession | null;
  exercises: Exercise[];
  recent_sessions: WorkoutSession[];
  recommendations: Record<number, OverloadRecommendation>;
  personal_records: {
    exercise_id: number;
    exercise_name: string;
    best_weight_kg: number;
    best_reps: number;
    best_e1rm: number;
    date: string;
  }[];
  weekly_muscle_volume: Record<string, number>;
}

interface WorkoutCompanionViewProps {
  language: Language;
}

export function WorkoutCompanionView({ language }: WorkoutCompanionViewProps) {
  const t = DICTIONARY[language];
  const [tab, setTab] = useState<'companion' | 'programs' | 'library' | 'history'>('companion');
  const [data, setData] = useState<WorkoutsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDayId, setSelectedDayId] = useState<number | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(null);
  const [weightInput, setWeightInput] = useState<number>(40);
  const [repsInput, setRepsInput] = useState<number>(10);
  const [rirInput, setRirInput] = useState<number>(2);
  const [loggingSet, setLoggingSet] = useState(false);

  // Rest timer
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  // Voice workout companion
  const [voiceInput, setVoiceInput] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Library search
  const [libraryQuery, setLibraryQuery] = useState('');

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<WorkoutsOverviewPayload>('/workouts/overview');
      setData(res);

      const activeProg = res.active_program;
      if (activeProg && activeProg.days.length > 0) {
        const dayId =
          res.active_session?.program_day_id ?? selectedDayId ?? activeProg.days[0].id;
        setSelectedDayId(dayId);
        const day = activeProg.days.find((d) => d.id === dayId) ?? activeProg.days[0];
        if (day && day.exercises.length > 0) {
          const exId =
            selectedExerciseId && day.exercises.some((e) => e.exercise_id === selectedExerciseId)
              ? selectedExerciseId
              : day.exercises[0].exercise_id;
          setSelectedExerciseId(exId);
          const rec = res.recommendations[exId];
          if (rec) {
            setWeightInput(rec.recommended_weight_kg);
            setRepsInput(rec.recommended_reps_plan[0] ?? 10);
          }
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load workout data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  useEffect(() => {
    if (!timerRunning || timerSeconds <= 0) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (timerSeconds === 0) setTimerRunning(false);
      return;
    }
    timerRef.current = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [timerRunning, timerSeconds]);

  function startRestTimer(sec: number) {
    setTimerSeconds(sec);
    setTimerRunning(true);
  }

  function formatTimer(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  const activeProgram = data?.active_program ?? null;
  const currentDay =
    activeProgram?.days.find((d) => d.id === selectedDayId) ?? activeProgram?.days[0] ?? null;
  const currentProgramExercise =
    currentDay?.exercises.find((e) => e.exercise_id === selectedExerciseId) ??
    currentDay?.exercises[0] ??
    null;
  const currentRec = currentProgramExercise
    ? data?.recommendations[currentProgramExercise.exercise_id]
    : undefined;

  const currentExerciseSets: ExerciseSetLog[] = (data?.active_session?.sets ?? []).filter(
    (s) => s.exercise_id === currentProgramExercise?.exercise_id
  );

  function selectExercise(exId: number) {
    setSelectedExerciseId(exId);
    const rec = data?.recommendations[exId];
    if (rec) {
      setWeightInput(rec.recommended_weight_kg);
      const nextIdx = (data?.active_session?.sets ?? []).filter((s) => s.exercise_id === exId).length;
      setRepsInput(rec.recommended_reps_plan[nextIdx] ?? rec.recommended_reps_plan[0] ?? 10);
    }
  }

  async function ensureActiveSession(): Promise<number | null> {
    if (data?.active_session) return data.active_session.id;
    if (!currentDay || !activeProgram) return null;
    const res = await apiRequest<{ session: WorkoutSession }>('/workouts/sessions', {
      method: 'POST',
      body: JSON.stringify({
        program_id: activeProgram.id,
        program_day_id: currentDay.id,
        day_name: currentDay.name,
      }),
    });
    setData((prev) => (prev ? { ...prev, active_session: res.session } : prev));
    return res.session.id;
  }

  async function handleStartSession() {
    setError(null);
    try {
      await ensureActiveSession();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not start workout session.');
    }
  }

  async function handleLogSet(e: React.FormEvent) {
    e.preventDefault();
    if (!currentProgramExercise || loggingSet) return;
    setLoggingSet(true);
    setError(null);
    try {
      const sessionId = await ensureActiveSession();
      if (!sessionId) return;
      const res = await apiRequest<{ set: ExerciseSetLog }>(`/workouts/sessions/${sessionId}/sets`, {
        method: 'POST',
        body: JSON.stringify({
          exercise_id: currentProgramExercise.exercise_id,
          weight_kg: Number(weightInput),
          reps: Number(repsInput),
          rir: Number(rirInput),
          rest_sec: currentProgramExercise.rest_sec,
        }),
      });
      setData((prev) => {
        if (!prev || !prev.active_session) return prev;
        return {
          ...prev,
          active_session: {
            ...prev.active_session,
            sets: [...prev.active_session.sets, res.set],
          },
        };
      });
      startRestTimer(currentProgramExercise.rest_sec);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to log set.');
    } finally {
      setLoggingSet(false);
    }
  }

  async function handleDeleteSet(setId: number) {
    try {
      await apiRequest(`/workouts/sets/${setId}`, { method: 'DELETE' });
      setData((prev) => {
        if (!prev || !prev.active_session) return prev;
        return {
          ...prev,
          active_session: {
            ...prev.active_session,
            sets: prev.active_session.sets.filter((s) => s.id !== setId),
          },
        };
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete set.');
    }
  }

  async function handleCompleteSession() {
    if (!data?.active_session) return;
    try {
      await apiRequest(`/workouts/sessions/${data.active_session.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ duration_min: 50 }),
      });
      setVoiceFeedback(
        language === 'fa'
          ? 'جلسه تمرینی با موفقیت ذخیره شد و آمار اضافه‌بار به‌روز شد.'
          : 'Workout session completed and saved to your progression history.'
      );
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not finish workout.');
    }
  }

  async function runVoiceCommand(transcriptOverride?: string) {
    const text = (transcriptOverride ?? voiceInput).trim();
    if (!text) return;
    setError(null);
    try {
      let sessionId = data?.active_session?.id ?? null;
      if (!sessionId && /completed|reps|kg|kilogram|تکرار|کیلو/i.test(text)) {
        sessionId = await ensureActiveSession();
      }
      const res = await apiRequest<{
        executed: boolean;
        spoken_response: string;
        logged_set?: ExerciseSetLog;
        start_timer_sec?: number;
      }>('/workouts/voice', {
        method: 'POST',
        body: JSON.stringify({
          transcript: text,
          active_session_id: sessionId,
          current_exercise_id: currentProgramExercise?.exercise_id ?? null,
          target_sets: currentProgramExercise?.target_sets ?? 3,
        }),
      });
      setVoiceFeedback(res.spoken_response);
      setVoiceInput('');
      if (res.start_timer_sec) {
        startRestTimer(res.start_timer_sec);
      }
      if (res.logged_set) {
        setData((prev) => {
          if (!prev || !prev.active_session) return prev;
          return {
            ...prev,
            active_session: {
              ...prev.active_session,
              sets: [...prev.active_session.sets, res.logged_set!],
            },
          };
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Voice command error.');
    }
  }

  function toggleSpeechRecognition() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceFeedback(
        'Browser speech recognition is unavailable here — type any voice command directly in the bar above.'
      );
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = language === 'fa' ? 'fa-IR' : 'en-US';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setVoiceInput(transcript);
        void runVoiceCommand(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleActivateProgram(programId: number) {
    await apiRequest('/workouts/programs/activate', {
      method: 'POST',
      body: JSON.stringify({ program_id: programId }),
    });
    await loadOverview();
  }

  if (loading && !data) {
    return <div className="h-64 rounded-xl bg-[#111318] border border-[#1E222B] animate-pulse" />;
  }

  const filteredLibrary = (data?.exercises ?? []).filter((ex) => {
    const q = libraryQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      ex.name.toLowerCase().includes(q) ||
      ex.name_fa.includes(q) ||
      ex.primary_muscle.toLowerCase().includes(q) ||
      ex.equipment.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Sub-navigation segmented control */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111318] border border-[#232732] overflow-x-auto max-w-full">
          {(
            [
              ['companion', t.workout.companionMode],
              ['programs', t.workout.programsTab],
              ['library', t.workout.libraryTab],
              ['history', t.workout.historyTab],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-[#1D222D] text-[#A3E635]'
                  : 'text-[#9DA5B4] hover:text-[#F4F5F7]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Rest Timer Strip */}
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#111318] border border-[#232732]">
          <Clock className="w-4 h-4 text-[#A3E635]" />
          <span className="text-sm font-mono-num font-semibold text-[#F4F5F7] min-w-[48px]">
            {formatTimer(timerSeconds)}
          </span>
          <button
            type="button"
            onClick={() => startRestTimer(90)}
            className="px-2 py-1 text-[11px] font-mono-num rounded bg-[#1A1F29] hover:bg-[#252C3A] text-[#D1D6E0]"
          >
            90s
          </button>
          <button
            type="button"
            onClick={() => startRestTimer(120)}
            className="px-2 py-1 text-[11px] font-mono-num rounded bg-[#1A1F29] hover:bg-[#252C3A] text-[#D1D6E0]"
          >
            2m
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerRunning(false);
              setTimerSeconds(0);
            }}
            aria-label="Reset rest timer"
            className="p-1 text-[#8E95A4] hover:text-[#F4F5F7]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-900/60 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* TAB 1: REAL-TIME WORKOUT COMPANION */}
      {tab === 'companion' && activeProgram && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Day & Exercise Picker Column */}
          <div className="lg:col-span-4 space-y-4">
            <div className="p-4 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#F4F5F7]">
                  {language === 'fa' ? activeProgram.name_fa : activeProgram.name}
                </h2>
                {data?.active_session ? (
                  <button
                    type="button"
                    onClick={() => void handleCompleteSession()}
                    className="px-3 py-1.5 rounded-lg bg-[#A3E635] text-[#090A0C] text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.workout.completeSession}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartSession()}
                    className="px-3 py-1.5 rounded-lg bg-[#A3E635] text-[#090A0C] text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{t.workout.startSession}</span>
                  </button>
                )}
              </div>

              {/* Day switcher */}
              <div className="grid grid-cols-3 gap-1.5">
                {activeProgram.days.map((day) => (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => {
                      setSelectedDayId(day.id);
                      if (day.exercises[0]) selectExercise(day.exercises[0].exercise_id);
                    }}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors truncate ${
                      currentDay?.id === day.id
                        ? 'bg-[#1A1F29] border-[#A3E635]/60 text-[#A3E635]'
                        : 'bg-[#0C0E12] border-[#1E222B] text-[#9DA5B4] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {language === 'fa' ? day.name_fa : day.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Exercise Checklist */}
            <div className="rounded-xl bg-[#111318] border border-[#232732] divide-y divide-[#1C2029]">
              {currentDay?.exercises.map((item) => {
                const doneCount = (data?.active_session?.sets ?? []).filter(
                  (s) => s.exercise_id === item.exercise_id
                ).length;
                const active = currentProgramExercise?.exercise_id === item.exercise_id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectExercise(item.exercise_id)}
                    className={`w-full min-h-[56px] px-4 py-3 text-start flex items-center justify-between gap-3 transition-colors ${
                      active ? 'bg-[#181C24]' : 'hover:bg-[#14171E]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium truncate ${
                          active ? 'text-[#A3E635]' : 'text-[#F4F5F7]'
                        }`}
                      >
                        {language === 'fa' ? item.exercise.name_fa : item.exercise.name}
                      </div>
                      <div className="text-xs text-[#8E95A4] font-mono-num">
                        {item.target_sets} × {item.rep_range_min}–{item.rep_range_max} · RIR {item.target_rir}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-mono-num shrink-0 ${
                        doneCount >= item.target_sets ? 'text-[#A3E635]' : 'text-[#8E95A4]'
                      }`}
                    >
                      {doneCount}/{item.target_sets}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Exercise Logging & Voice Companion Column */}
          <div className="lg:col-span-8 space-y-4">
            {/* Voice Command Bar */}
            <div className="p-4 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSpeechRecognition}
                  aria-label={listening ? t.workout.stopMic : t.workout.listenMic}
                  className={`min-h-[44px] px-3.5 rounded-lg font-medium text-xs flex items-center justify-center gap-2 shrink-0 transition-colors ${
                    listening
                      ? 'bg-red-500/20 border border-red-500/60 text-red-300'
                      : 'bg-[#1A1F29] border border-[#2A303E] text-[#E2E6EE] hover:border-[#A3E635]/60'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#A3E635]" />}
                  <span>{listening ? t.workout.stopMic : t.workout.listenMic}</span>
                </button>
                <input
                  type="text"
                  value={voiceInput}
                  onChange={(e) => setVoiceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void runVoiceCommand();
                    }
                  }}
                  placeholder={t.workout.voiceCommandPlaceholder}
                  aria-label="Voice workout command"
                  className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#090A0C] border border-[#262B36] text-sm text-[#F4F5F7] placeholder:text-[#687082]"
                />
                <button
                  type="button"
                  onClick={() => void runVoiceCommand()}
                  className="min-h-[44px] px-4 rounded-lg bg-[#A3E635] hover:bg-[#B4F052] text-[#090A0C] text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {t.workout.runVoiceCmd}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'I completed 10 reps with 40 kilograms',
                  'Start my rest timer',
                  "What's my previous bench press weight?",
                  'Replace this exercise',
                  'How many sets do I have left?',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void runVoiceCommand(sample)}
                    className="px-2.5 py-1 rounded-md bg-[#161A22] hover:bg-[#1E2430] text-[11px] text-[#9DA5B4] hover:text-[#F4F5F7] transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
              {voiceFeedback && (
                <p
                  data-testid="voice-feedback"
                  className="text-xs text-[#A3E635] pt-1 border-t border-[#1C2029]"
                >
                  {voiceFeedback}
                </p>
              )}
            </div>

            {currentProgramExercise && (
              <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-[#F4F5F7]">
                      {language === 'fa'
                        ? currentProgramExercise.exercise.name_fa
                        : currentProgramExercise.exercise.name}
                    </h3>
                    <p className="text-xs text-[#8E95A4] mt-1">
                      {currentProgramExercise.exercise.primary_muscle}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {currentProgramExercise.exercise.equipment}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      Rest {currentProgramExercise.rest_sec}s
                    </p>
                  </div>
                  <div className="text-xs font-mono-num text-[#9DA5B4]">
                    Target: {currentProgramExercise.target_sets} × {currentProgramExercise.rep_range_min}–
                    {currentProgramExercise.rep_range_max} @ RIR {currentProgramExercise.target_rir}
                  </div>
                </div>

                {/* Previous Session vs Progressive Overload Recommendation */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#1C2029]">
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#8E95A4]">
                      {t.workout.previousSession}
                    </div>
                    {currentRec && currentRec.previous_sets.length > 0 ? (
                      <div className="space-y-1 text-xs font-mono-num text-[#D1D6E0]">
                        {currentRec.previous_sets.map((s) => (
                          <div key={s.set_number}>
                            Set {s.set_number}: {s.weight_kg} kg × {s.reps} reps
                            {s.rir !== null ? ` (RIR ${s.rir})` : ''}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#7D8596]">No prior sets logged yet.</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#A3E635]">
                      {t.workout.recommendedNext}
                    </div>
                    {currentRec && (
                      <>
                        <div className="text-sm font-mono-num font-semibold text-[#F4F5F7]">
                          {currentRec.recommended_weight_kg} kg · Reps:{' '}
                          {currentRec.recommended_reps_plan.join(', ')}
                        </div>
                        <p className="text-xs text-[#9DA5B4] leading-relaxed">{currentRec.reason}</p>
                      </>
                    )}
                  </div>
                </div>

                {/* One-Handed Mobile-Friendly Set Logger */}
                <form
                  onSubmit={handleLogSet}
                  className="pt-4 border-t border-[#1C2029] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-4 space-y-1.5">
                    <label htmlFor="set-weight-input" className="text-xs text-[#9DA5B4]">
                      {t.workout.weightKg}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWeightInput((w) => Math.max(0, w - 2.5))}
                        aria-label="Decrease weight"
                        className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1A1F29] hover:bg-[#242B38] flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        id="set-weight-input"
                        type="number"
                        step="0.5"
                        min="0"
                        max="500"
                        value={weightInput}
                        onChange={(e) => setWeightInput(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 rounded-lg bg-[#090A0C] border border-[#262B36] text-center font-mono-num text-base font-semibold text-[#F4F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setWeightInput((w) => w + 2.5)}
                        aria-label="Increase weight"
                        className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1A1F29] hover:bg-[#242B38] flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-3 space-y-1.5">
                    <label htmlFor="set-reps-input" className="text-xs text-[#9DA5B4]">
                      {t.workout.reps}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRepsInput((r) => Math.max(1, r - 1))}
                        aria-label="Decrease reps"
                        className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1A1F29] hover:bg-[#242B38] flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        id="set-reps-input"
                        type="number"
                        min="1"
                        max="60"
                        value={repsInput}
                        onChange={(e) => setRepsInput(Number(e.target.value))}
                        className="w-full min-h-[44px] px-2 rounded-lg bg-[#090A0C] border border-[#262B36] text-center font-mono-num text-base font-semibold text-[#F4F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => setRepsInput((r) => r + 1)}
                        aria-label="Increase reps"
                        className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1A1F29] hover:bg-[#242B38] flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <label htmlFor="set-rir-select" className="text-xs text-[#9DA5B4]">
                      {t.workout.rir}
                    </label>
                    <select
                      id="set-rir-select"
                      value={rirInput}
                      onChange={(e) => setRirInput(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[#090A0C] border border-[#262B36] font-mono-num text-sm text-[#F4F5F7]"
                    >
                      {[0, 1, 2, 3, 4].map((v) => (
                        <option key={v} value={v}>
                          RIR {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={loggingSet}
                      className="w-full min-h-[44px] px-4 rounded-lg bg-[#A3E635] hover:bg-[#B4F052] text-[#090A0C] font-semibold text-sm transition-colors whitespace-nowrap"
                    >
                      {t.workout.logSet}
                    </button>
                  </div>
                </form>

                {/* Logged Sets Today */}
                <div className="space-y-2">
                  {currentExerciseSets.length > 0 ? (
                    <div className="divide-y divide-[#1C2029] border-t border-[#1C2029]" data-testid="logged-sets-list">
                      {currentExerciseSets.map((s) => (
                        <div
                          key={s.id}
                          className="py-2.5 flex items-center justify-between text-sm font-mono-num"
                        >
                          <div className="flex items-center gap-4">
                            <span className="text-[#8E95A4]">Set {s.set_number}</span>
                            <span className="text-[#F4F5F7] font-semibold">
                              {s.weight_kg} kg × {s.reps}
                            </span>
                            <span className="text-xs text-[#A3E635]">RIR {s.rir ?? 2}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSet(s.id)}
                            aria-label={`Remove set ${s.set_number}`}
                            className="p-1.5 text-[#7D8596] hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#7D8596] pt-1">
                      No sets logged for this exercise in today&apos;s session yet.
                    </p>
                  )}
                </div>

                {/* Technique, Mistakes & Substitutions */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[#1C2029] text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-[#E2E6EE]">{t.workout.instructions}</div>
                    <p className="text-[#9DA5B4] leading-relaxed">
                      {currentProgramExercise.exercise.instructions}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-amber-400">{t.workout.commonMistakes}</div>
                    <p className="text-[#9DA5B4] leading-relaxed">
                      {currentProgramExercise.exercise.common_mistakes}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-[#A3E635]">{t.workout.substitutes}</div>
                    <ul className="text-[#9DA5B4] space-y-1">
                      {currentProgramExercise.exercise.substitutions.map((sub) => (
                        <li key={sub} className="flex items-center gap-1.5">
                          <RefreshCw className="w-3 h-3 text-[#6F7787] shrink-0" />
                          <span>{sub}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TRAINING PROGRAMS */}
      {tab === 'programs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {(data?.programs ?? []).map((prog) => (
            <div
              key={prog.id}
              className={`p-5 rounded-xl bg-[#111318] border space-y-4 ${
                prog.is_active ? 'border-[#A3E635]/60' : 'border-[#232732]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#F4F5F7]">
                    {language === 'fa' ? prog.name_fa : prog.name}
                  </h3>
                  <p className="text-xs text-[#8E95A4] mt-0.5">
                    {prog.days_per_week} days/week · {prog.level} · {prog.structure.replace('_', ' ')}
                  </p>
                </div>
                {prog.is_active ? (
                  <span className="text-xs font-medium text-[#A3E635]">{t.workout.activeProgram}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleActivateProgram(prog.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#1A1F29] hover:bg-[#252C3A] text-xs font-medium text-[#F4F5F7]"
                  >
                    {t.workout.activateProgram}
                  </button>
                )}
              </div>
              <p className="text-xs text-[#9DA5B4] leading-relaxed">{prog.notes}</p>
              <div className="space-y-2.5 pt-2 border-t border-[#1C2029]">
                {prog.days.map((d) => (
                  <div key={d.id} className="text-xs space-y-1">
                    <div className="font-semibold text-[#E2E6EE]">
                      {language === 'fa' ? d.name_fa : d.name}{' '}
                      <span className="font-normal text-[#7D8596]">— {d.focus}</span>
                    </div>
                    <div className="text-[#9DA5B4]">
                      {d.exercises
                        .map((e) => `${language === 'fa' ? e.exercise.name_fa : e.exercise.name} (${e.target_sets}×${e.rep_range_min}-${e.rep_range_max})`)
                        .join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: EXERCISE LIBRARY */}
      {tab === 'library' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#7D8596] absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={libraryQuery}
              onChange={(e) => setLibraryQuery(e.target.value)}
              placeholder={`${t.common.search}... (Chest, Squat, Cable...)`}
              className="w-full min-h-[42px] ps-10 pe-4 rounded-xl bg-[#111318] border border-[#232732] text-sm text-[#F4F5F7]"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLibrary.map((ex) => (
              <div key={ex.id} className="p-4 rounded-xl bg-[#111318] border border-[#232732] space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[#F4F5F7]">
                      {language === 'fa' ? ex.name_fa : ex.name}
                    </h4>
                    <div className="text-xs text-[#8E95A4]">
                      {ex.primary_muscle} · {ex.equipment} · {ex.difficulty} · Rest {ex.default_rest_sec}s
                    </div>
                  </div>
                  <Dumbbell className="w-4 h-4 text-[#6F7787] shrink-0" />
                </div>
                <p className="text-xs text-[#9DA5B4] leading-relaxed">{ex.instructions}</p>
                <div className="text-xs text-[#7D8596] pt-1 border-t border-[#1C2029]">
                  Substitutes: {ex.substitutions.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: HISTORY, PERSONAL RECORDS & WEEKLY VOLUME */}
      {tab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F5F7]">
                <Trophy className="w-4 h-4 text-[#A3E635]" />
                <h3>{t.workout.personalRecords}</h3>
              </div>
              <div className="divide-y divide-[#1C2029]">
                {(data?.personal_records ?? []).slice(0, 8).map((pr) => (
                  <div key={pr.exercise_id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="text-[#F4F5F7] font-medium">{pr.exercise_name}</div>
                      <div className="text-[#7D8596] font-mono-num">
                        {pr.best_weight_kg} kg × {pr.best_reps} · {pr.date}
                      </div>
                    </div>
                    <span className="font-mono-num font-semibold text-[#A3E635]">
                      {pr.best_e1rm} kg
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
              <h3 className="text-sm font-semibold text-[#F4F5F7]">{t.workout.weeklyVolume}</h3>
              <div className="space-y-2.5">
                {Object.entries(data?.weekly_muscle_volume ?? {})
                  .sort((a, b) => b[1] - a[1])
                  .map(([muscle, sets]) => (
                    <div key={muscle} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#D1D6E0]">{muscle}</span>
                        <span className="font-mono-num text-[#A3E635]">{sets} sets</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#1C2029] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#A3E635]"
                          style={{ width: `${Math.min(100, (sets / 14) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
            <h3 className="text-sm font-semibold text-[#F4F5F7]">Recent Completed Workouts</h3>
            <div className="divide-y divide-[#1C2029]">
              {(data?.recent_sessions ?? []).map((sess) => (
                <div key={sess.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-[#F4F5F7]">{sess.day_name}</span>
                    <span className="text-xs font-mono-num text-[#8E95A4]">
                      {sess.session_date} · {sess.duration_min ?? 50} min · {sess.sets.length} sets
                    </span>
                  </div>
                  <div className="text-xs text-[#9DA5B4] font-mono-num">
                    {Array.from(
                      new Map(
                        sess.sets.map((s) => [
                          s.exercise_name ?? String(s.exercise_id),
                          `${s.exercise_name ?? ''}: ${s.weight_kg}kg×${s.reps}`,
                        ])
                      ).values()
                    ).join('  /  ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
