import React, { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  BarChart,
  Bar,
  ReferenceLine,
} from 'recharts';
import { ArrowRight, Check, Droplets, Dumbbell, Flame, Moon, Plus, ScanLine, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { DICTIONARY } from '../lib/i18n';
import type { Language, NavSection, RecoveryLog, UserProfile } from '../types/fitness';

interface DashboardPayload {
  today: string;
  profile: UserProfile;
  nutrition_today: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
    estimated_cost: number;
    remaining_calories: number;
    entries_count: number;
  };
  recovery_today: RecoveryLog | null;
  today_workout: {
    program_id: number;
    program_name: string;
    program_name_fa: string;
    day_id: number;
    day_name: string;
    day_name_fa: string;
    focus: string;
    exercise_count: number;
    total_sets: number;
  } | null;
  weekly_workouts: { completed: number; planned: number };
  charts: {
    measurements: { recorded_date: string; weight_kg: number; waist_cm: number | null }[];
    nutrition_history: { log_date: string; calories: number; protein_g: number }[];
    strength_series: { name: string; points: { date: string; e1rm: number }[] }[];
  };
  intelligence_summary: {
    status: string;
    top_insight: {
      title: string;
      observed_pattern: string;
      supporting_data: string;
      suggested_action: string;
    } | null;
    pending_recommendations: number;
  };
}

interface DashboardViewProps {
  language: Language;
  onNavigate: (section: NavSection) => void;
  onQuickScanMeal: () => void;
  onProfileLoaded?: (profile: UserProfile) => void;
}

export function DashboardView({
  language,
  onNavigate,
  onQuickScanMeal,
  onProfileLoaded,
}: DashboardViewProps) {
  const t = DICTIONARY[language];
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waterSaving, setWaterSaving] = useState(false);

  // Daily recovery check-in form state
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [sleepQuality, setSleepQuality] = useState(8);
  const [steps, setSteps] = useState(6500);
  const [soreness, setSoreness] = useState(3);
  const [fatigue, setFatigue] = useState(3);
  const [energy, setEnergy] = useState(8);
  const [isRestDay, setIsRestDay] = useState(false);
  const [checkInSaved, setCheckInSaved] = useState(false);

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardPayload>('/dashboard');
      setData(res);
      onProfileLoaded?.(res.profile);
      if (res.recovery_today) {
        setSleepHours(res.recovery_today.sleep_hours);
        setSleepQuality(res.recovery_today.sleep_quality);
        setSteps(res.recovery_today.steps);
        setSoreness(res.recovery_today.soreness);
        setFatigue(res.recovery_today.fatigue);
        setEnergy(res.recovery_today.energy);
        setIsRestDay(Boolean(res.recovery_today.is_rest_day));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  async function addWater(deltaMl: number) {
    if (waterSaving) return;
    setWaterSaving(true);
    try {
      const res = await apiRequest<{ recovery: RecoveryLog }>('/recovery/water', {
        method: 'POST',
        body: JSON.stringify({ delta_ml: deltaMl }),
      });
      setData((prev) => (prev ? { ...prev, recovery_today: res.recovery } : prev));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to log water.');
    } finally {
      setWaterSaving(false);
    }
  }

  async function handleSaveCheckIn(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ recovery: RecoveryLog }>('/recovery', {
        method: 'POST',
        body: JSON.stringify({
          sleep_hours: Number(sleepHours),
          sleep_quality: Number(sleepQuality),
          steps: Number(steps),
          water_ml: data?.recovery_today?.water_ml ?? 2000,
          soreness: Number(soreness),
          fatigue: Number(fatigue),
          energy: Number(energy),
          is_rest_day: isRestDay,
        }),
      });
      setData((prev) => (prev ? { ...prev, recovery_today: res.recovery } : prev));
      setCheckInSaved(true);
      setTimeout(() => {
        setCheckInSaved(false);
        setCheckInOpen(false);
      }, 900);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save check-in.');
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 rounded-xl bg-[#111318] border border-[#1E222B]" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-[#111318] border border-[#1E222B]" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-6 rounded-xl bg-[#111318] border border-red-900/50 space-y-3">
        <p className="text-sm text-red-400">{error}</p>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="px-4 py-2 rounded-lg bg-[#A3E635] text-[#090A0C] text-sm font-semibold"
        >
          {t.common.retry}
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { profile, nutrition_today, recovery_today, today_workout, weekly_workouts, charts, intelligence_summary } = data;
  const calPct = Math.min(100, Math.round((nutrition_today.calories / Math.max(1, profile.daily_calorie_target)) * 100));
  const proteinPct = Math.min(100, Math.round((nutrition_today.protein_g / Math.max(1, profile.protein_target_g)) * 100));
  const carbsPct = Math.min(100, Math.round((nutrition_today.carbs_g / Math.max(1, profile.carbs_target_g)) * 100));
  const fatPct = Math.min(100, Math.round((nutrition_today.fat_g / Math.max(1, profile.fat_target_g)) * 100));
  const waterMl = recovery_today?.water_ml ?? 0;
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, profile.water_target_ml)) * 100));

  const primaryStrengthSeries = charts.strength_series[0];

  return (
    <div className="space-y-6">
      {/* Primary Action Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#232732] bg-[#111318]">
        <img
          src="/src/assets/images/hero_gym_atmosphere_1796211044226.jpg"
          alt="Minimalist strength training rack"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#090A0C]/95 via-[#090A0C]/80 to-[#090A0C]/45" />
        <div className="relative p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium text-[#A3E635] tracking-wide">
              {profile.transformation_phase}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F5F7]">
              {today_workout
                ? language === 'fa'
                  ? today_workout.day_name_fa
                  : today_workout.day_name
                : t.dashboard.title}
            </h2>
            {today_workout && (
              <p className="text-sm text-[#B3BAC7]">
                {language === 'fa' ? today_workout.program_name_fa : today_workout.program_name}
                <span className="mx-2 text-[#4B5366]" aria-hidden="true">·</span>
                <span>{today_workout.focus}</span>
                <span className="mx-2 text-[#4B5366]" aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {today_workout.exercise_count} {language === 'fa' ? 'حرکت' : 'exercises'} / {today_workout.total_sets}{' '}
                  {language === 'fa' ? 'ست' : 'sets'}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('workout')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#A3E635] hover:bg-[#B4F052] text-[#090A0C] font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Dumbbell className="w-4 h-4" />
              <span>{t.dashboard.startWorkout}</span>
            </button>
            <button
              type="button"
              onClick={onQuickScanMeal}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#181B22]/90 hover:bg-[#222733] border border-[#2D3342] text-[#F4F5F7] font-medium text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <ScanLine className="w-4 h-4 text-[#A3E635]" />
              <span>{t.dashboard.scanMeal}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Core Daily KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Weight & Objective */}
        <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
          <div className="flex items-center justify-between text-xs text-[#8E95A4]">
            <span>{t.dashboard.currentWeight}</span>
            <span className="font-mono-num">
              {t.dashboard.targetWeight} {profile.target_weight_kg} {t.common.kg}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono-num text-[#F4F5F7]">
              {profile.current_weight_kg.toFixed(1)}
            </span>
            <span className="text-sm text-[#8E95A4]">{t.common.kg}</span>
          </div>
          <div className="text-xs text-[#9DA5B4] flex items-center justify-between pt-1 border-t border-[#1C2029]">
            <span>{language === 'fa' ? 'دور کمر هدف' : 'Waist target'}</span>
            <span className="font-mono-num text-[#D1D6E0]">
              {charts.measurements[charts.measurements.length - 1]?.waist_cm ?? '—'} → {profile.target_waist_cm}{' '}
              {t.common.cm}
            </span>
          </div>
        </div>

        {/* Daily Calories */}
        <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
          <div className="flex items-center justify-between text-xs text-[#8E95A4]">
            <span>{t.dashboard.dailyCalories}</span>
            <span className="font-mono-num">
              {profile.daily_calorie_target} {t.common.kcal}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono-num text-[#F4F5F7]">
                {nutrition_today.calories}
              </span>
              <span className="text-xs text-[#8E95A4]">{t.common.kcal}</span>
            </div>
            <span
              className={`text-xs font-mono-num font-medium ${
                nutrition_today.remaining_calories >= 0 ? 'text-[#A3E635]' : 'text-amber-400'
              }`}
            >
              {Math.abs(nutrition_today.remaining_calories)}{' '}
              {nutrition_today.remaining_calories >= 0 ? t.dashboard.remaining : t.dashboard.overTarget}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#1C2029] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#A3E635] transition-all duration-300"
              style={{ width: `${calPct}%` }}
            />
          </div>
        </div>

        {/* Hydration with One-Tap Log */}
        <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
          <div className="flex items-center justify-between text-xs text-[#8E95A4]">
            <span>{t.dashboard.waterIntake}</span>
            <span className="font-mono-num">
              {profile.water_target_ml} {t.common.ml}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono-num text-[#F4F5F7]" data-testid="water-intake-value">
                {waterMl}
              </span>
              <span className="text-xs text-[#8E95A4]">{t.common.ml}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={waterSaving}
                onClick={() => void addWater(250)}
                aria-label="Add 250 ml water"
                className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1F29] hover:bg-[#242B38] text-xs font-mono-num text-[#E2E6EE] flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3 h-3 text-[#A3E635]" />
                250
              </button>
              <button
                type="button"
                disabled={waterSaving}
                onClick={() => void addWater(500)}
                aria-label="Add 500 ml water"
                className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1F29] hover:bg-[#242B38] text-xs font-mono-num text-[#E2E6EE] flex items-center gap-1 transition-colors"
              >
                <Droplets className="w-3 h-3 text-sky-400" />
                500
              </button>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#1C2029] overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-400 transition-all duration-300"
              style={{ width: `${waterPct}%` }}
            />
          </div>
        </div>

        {/* Weekly Workouts & Recovery */}
        <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
          <div className="flex items-center justify-between text-xs text-[#8E95A4]">
            <span>{t.dashboard.weeklyWorkouts}</span>
            <span className="font-mono-num">
              {t.dashboard.sleepDuration}: {recovery_today?.sleep_hours ?? '—'}h
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold font-mono-num text-[#F4F5F7]">
                {weekly_workouts.completed}
              </span>
              <span className="text-sm font-mono-num text-[#8E95A4]">
                / {weekly_workouts.planned}
              </span>
            </div>
            <div className="text-end">
              <div className="text-xs font-mono-num text-[#A3E635]">
                {t.dashboard.recoveryStatus} {recovery_today?.readiness_score ?? 75}/100
              </div>
              <div className="text-[11px] font-mono-num text-[#8E95A4]">
                {(recovery_today?.steps ?? 0).toLocaleString()} {language === 'fa' ? 'قدم' : 'steps'}
              </div>
            </div>
          </div>
          <div className="pt-1 border-t border-[#1C2029] flex items-center justify-between">
            <span className="text-[11px] text-[#7D8596] truncate">{t.dashboard.nonMedicalNote}</span>
            <button
              type="button"
              onClick={() => setCheckInOpen((v) => !v)}
              className="text-xs font-medium text-[#A3E635] hover:underline whitespace-nowrap shrink-0 ms-2"
            >
              {t.dashboard.dailyCheckIn}
            </button>
          </div>
        </div>
      </section>

      {/* Expandable Daily Recovery Check-In Panel */}
      {checkInOpen && (
        <form
          onSubmit={handleSaveCheckIn}
          className="p-5 rounded-xl bg-[#111318] border border-[#2D3342] space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#F4F5F7]">{t.dashboard.dailyCheckIn}</h3>
              <p className="text-xs text-[#8E95A4]">{t.dashboard.nonMedicalNote}</p>
            </div>
            <button
              type="button"
              onClick={() => setCheckInOpen(false)}
              className="text-xs text-[#8E95A4] hover:text-[#F4F5F7]"
            >
              {t.common.close}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <label className="space-y-1.5 text-xs text-[#9DA5B4]">
              <span>{t.dashboard.sleepDuration} (h)</span>
              <input
                type="number"
                step="0.1"
                min="2"
                max="15"
                value={sleepHours}
                onChange={(e) => setSleepHours(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0C] border border-[#262B36] text-sm font-mono-num text-[#F4F5F7]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#9DA5B4]">
              <span>{language === 'fa' ? 'کیفیت خواب (۱-۱۰)' : 'Sleep Quality (1-10)'}</span>
              <input
                type="number"
                min="1"
                max="10"
                value={sleepQuality}
                onChange={(e) => setSleepQuality(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0C] border border-[#262B36] text-sm font-mono-num text-[#F4F5F7]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#9DA5B4]">
              <span>{t.dashboard.dailySteps}</span>
              <input
                type="number"
                step="250"
                min="0"
                max="50000"
                value={steps}
                onChange={(e) => setSteps(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0C] border border-[#262B36] text-sm font-mono-num text-[#F4F5F7]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#9DA5B4]">
              <span>{language === 'fa' ? 'کوفتگی عضلانی (۱-۱۰)' : 'Soreness (1-10)'}</span>
              <input
                type="number"
                min="1"
                max="10"
                value={soreness}
                onChange={(e) => setSoreness(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0C] border border-[#262B36] text-sm font-mono-num text-[#F4F5F7]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#9DA5B4]">
              <span>{language === 'fa' ? 'خستگی (۱-۱۰)' : 'Fatigue (1-10)'}</span>
              <input
                type="number"
                min="1"
                max="10"
                value={fatigue}
                onChange={(e) => setFatigue(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0C] border border-[#262B36] text-sm font-mono-num text-[#F4F5F7]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#9DA5B4]">
              <span>{language === 'fa' ? 'سطح انرژی (۱-۱۰)' : 'Energy (1-10)'}</span>
              <input
                type="number"
                min="1"
                max="10"
                value={energy}
                onChange={(e) => setEnergy(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#090A0C] border border-[#262B36] text-sm font-mono-num text-[#F4F5F7]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="flex items-center gap-2 text-xs text-[#C7CDD8] cursor-pointer">
              <input
                type="checkbox"
                checked={isRestDay}
                onChange={(e) => setIsRestDay(e.target.checked)}
                className="rounded border-[#2D3342] bg-[#090A0C] accent-[#A3E635]"
              />
              <span>{language === 'fa' ? 'امروز روز استراحت است' : 'Mark today as a rest day'}</span>
            </label>
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#A3E635] hover:bg-[#B4F052] text-[#090A0C] text-xs font-semibold flex items-center gap-1.5"
            >
              {checkInSaved ? <Check className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{checkInSaved ? (language === 'fa' ? 'ذخیره شد' : 'Saved') : t.dashboard.saveCheckIn}</span>
            </button>
          </div>
        </form>
      )}

      {/* Macros Row + Fitness Intelligence Brief */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F4F5F7]">{t.dashboard.macrosToday}</h3>
            <button
              type="button"
              onClick={() => onNavigate('nutrition')}
              className="text-xs text-[#A3E635] hover:underline flex items-center gap-1"
            >
              <span>{t.nutrition.dailyLog}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                label: t.common.protein,
                val: nutrition_today.protein_g,
                target: profile.protein_target_g,
                pct: proteinPct,
                bar: 'bg-[#A3E635]',
              },
              {
                label: t.common.carbs,
                val: nutrition_today.carbs_g,
                target: profile.carbs_target_g,
                pct: carbsPct,
                bar: 'bg-sky-400',
              },
              {
                label: t.common.fat,
                val: nutrition_today.fat_g,
                target: profile.fat_target_g,
                pct: fatPct,
                bar: 'bg-amber-400',
              },
            ].map((m) => (
              <div key={m.label} className="space-y-2">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-[#9DA5B4]">{m.label}</span>
                  <span className="font-mono-num text-[#F4F5F7]">
                    {m.val}g <span className="text-[#6F7787]">/ {m.target}g</span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#1C2029] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${m.bar} transition-all duration-300`}
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono-num text-[#7D8596]">{m.pct}%</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 p-5 rounded-xl bg-[#111318] border border-[#232732] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#A3E635] font-medium flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {t.dashboard.intelligenceBrief}
              </span>
              <span className="text-[#8E95A4] font-mono-num">
                {intelligence_summary.status.replace('_', ' ')}
              </span>
            </div>
            {intelligence_summary.top_insight ? (
              <>
                <h3 className="text-sm font-semibold text-[#F4F5F7]">
                  {intelligence_summary.top_insight.title}
                </h3>
                <p className="text-xs text-[#9DA5B4] leading-relaxed">
                  {intelligence_summary.top_insight.observed_pattern}
                </p>
                <p className="text-[11px] font-mono-num text-[#7D8596]">
                  {intelligence_summary.top_insight.supporting_data}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#9DA5B4]">
                Log workouts and measurements consistently to unlock plateau & recomposition detection.
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 pt-2 border-t border-[#1C2029]">
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-[#A3E635] hover:underline flex items-center gap-1"
            >
              <span>{t.dashboard.viewAnalytics}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <span className="text-[#2E3442]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('coach')}
              className="text-xs font-medium text-[#D1D6E0] hover:text-[#F4F5F7]"
            >
              {t.nav.coach}
            </button>
          </div>
        </div>
      </section>

      {/* Progress Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Weight & Waist Chart */}
        <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F4F5F7]">{t.dashboard.weightWaistChart}</h3>
            <span className="text-xs font-mono-num text-[#8E95A4]">kg / cm</span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.measurements} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="#1E222B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="recorded_date"
                  tick={{ fill: '#7D8596', fontSize: 11 }}
                  tickFormatter={(v: string) => v.slice(5)}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  domain={['dataMin - 1', 'dataMax + 1']}
                  tick={{ fill: '#7D8596', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={['dataMin - 1', 'dataMax + 1']}
                  hide
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E1014',
                    borderColor: '#2D3342',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="weight_kg"
                  name="Weight (kg)"
                  stroke="#A3E635"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#A3E635' }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="waist_cm"
                  name="Waist (cm)"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#38BDF8' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Strength Progression Chart */}
        <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F4F5F7]">{t.dashboard.strengthChart}</h3>
            <span className="text-xs text-[#8E95A4] truncate max-w-[130px]">
              {primaryStrengthSeries?.name ?? '—'}
            </span>
          </div>
          <div className="h-52 w-full">
            {primaryStrengthSeries && primaryStrengthSeries.points.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={primaryStrengthSeries.points}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1E222B" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: '#7D8596', fontSize: 11 }}
                    tickFormatter={(v: string) => v.slice(5)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={['dataMin - 4', 'dataMax + 4']}
                    tick={{ fill: '#7D8596', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0E1014',
                      borderColor: '#2D3342',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="e1rm"
                    name="Est. 1RM (kg)"
                    stroke="#A3E635"
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: '#A3E635' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#7D8596]">
                Log 2+ sessions to chart strength progression.
              </div>
            )}
          </div>
        </div>

        {/* Calorie & Protein Adherence Chart */}
        <div className="p-5 rounded-xl bg-[#111318] border border-[#232732] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F4F5F7]">{t.dashboard.adherenceChart}</h3>
            <span className="text-xs font-mono-num text-[#8E95A4] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[#A3E635]" />
              {profile.daily_calorie_target}
            </span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={charts.nutrition_history}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid stroke="#1E222B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="log_date"
                  tick={{ fill: '#7D8596', fontSize: 11 }}
                  tickFormatter={(v: string) => v.slice(5)}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#7D8596', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E1014',
                    borderColor: '#2D3342',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine y={profile.daily_calorie_target} stroke="#A3E635" strokeDasharray="4 4" />
                <Bar dataKey="calories" name="Calories" fill="#3B4254" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
