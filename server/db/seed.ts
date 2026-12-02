import { db } from './database';
import { calculateTdeeAndTargets } from '../services/nutritionMath';

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function seedInitialDataIfEmpty(): void {
  const existingUser = db.prepare(`SELECT id FROM users LIMIT 1`).get() as { id: number } | undefined;
  if (existingUser) return;

  const insertAll = db.transaction(() => {
    // 1. Create single personal user
    const userRes = db
      .prepare(`INSERT INTO users (display_name, passcode_hash) VALUES (?, NULL)`)
      .run('Personal Athlete');
    const userId = Number(userRes.lastInsertRowid);

    // 2. Exact Initial User Profile from specification
    const targets = calculateTdeeAndTargets({
      age: 25,
      sex: 'male',
      height_cm: 185,
      weight_kg: 94,
      activity_level: 'sedentary',
      primary_goal: 'hybrid_physique',
    });

    db.prepare(`
      INSERT INTO user_profiles (
        user_id, name, age, sex, height_cm, current_weight_kg, target_weight_kg, target_waist_cm,
        experience_level, training_location, training_frequency, training_preference,
        primary_goal, muscle_preference, nutrition_budget_tier, monthly_food_budget, budget_currency,
        activity_level, transformation_phase, daily_calorie_target, protein_target_g,
        carbs_target_g, fat_target_g, water_target_ml, steps_target, sleep_target_hours, preferred_language
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      'Personal Athlete',
      25,
      'male',
      185,
      94.0,
      86.0,
      86.0,
      'returning_beginner',
      'full_gym',
      3,
      'full_body',
      'hybrid_physique',
      'Balanced full-body development',
      'moderate',
      260,
      'USD',
      'sedentary',
      'Phase 1 · Body Recomposition & Adaptation',
      targets.daily_calorie_target,
      targets.protein_target_g,
      targets.carbs_target_g,
      targets.fat_target_g,
      targets.water_target_ml,
      7500,
      7.5,
      'en'
    );

    // 3. Seed Exercise Library (Full Gym, beginner-friendly + substitutions)
    const exercisesSeed = [
      {
        slug: 'barbell-bench-press',
        name: 'Barbell Bench Press',
        name_fa: 'پرس سینه هالتر',
        primary_muscle: 'Chest',
        secondary: ['Triceps', 'Shoulders'],
        equipment: 'Barbell & Flat Bench',
        difficulty: 'beginner',
        instructions:
          'Retract and depress shoulder blades into the bench. Grip slightly wider than shoulders, lower bar under control to lower chest, pause softly, press back up in a slight diagonal arc.',
        mistakes:
          'Flaring elbows 90 degrees, bouncing bar off sternum, lifting glutes off bench.',
        subs: ['Dumbbell Flat Bench Press', 'Machine Chest Press', 'Incline Dumbbell Press'],
        rest: 150,
      },
      {
        slug: 'goblet-squat',
        name: 'Barbell Back Squat',
        name_fa: 'اسکات هالتر از پشت',
        primary_muscle: 'Quads',
        secondary: ['Glutes', 'Core'],
        equipment: 'Barbell & Squat Rack',
        difficulty: 'beginner',
        instructions:
          'Brace core with 360-degree breath, sit hips back and down keeping knees tracking over toes until thighs are at least parallel, drive evenly through mid-foot.',
        mistakes: 'Knees caving inward, heels rising off the floor, losing upper-back tension.',
        subs: ['Leg Press', 'Dumbbell Goblet Squat', 'Hack Squat Machine'],
        rest: 150,
      },
      {
        slug: 'lat-pulldown',
        name: 'Lat Pulldown (Wide Neutral)',
        name_fa: 'لت سیم‌کش دست باز خنثی',
        primary_muscle: 'Back',
        secondary: ['Biceps', 'Rear Delts'],
        equipment: 'Cable Pulldown Machine',
        difficulty: 'beginner',
        instructions:
          'Lean back 10–15 degrees, initiate by pulling shoulder blades down, drive elbows toward your pockets until bar reaches upper chest, control the eccentric fully.',
        mistakes: 'Swinging torso excessively, shrugging shoulders at the top, pulling behind neck.',
        subs: ['Assisted Pull-Up', 'Single-Arm Lat Pulldown', 'Seated Cable Row'],
        rest: 120,
      },
      {
        slug: 'romanian-deadlift',
        name: 'Dumbbell Romanian Deadlift',
        name_fa: 'ددلیفت رومانیایی دمبل',
        primary_muscle: 'Hamstrings',
        secondary: ['Glutes', 'Back'],
        equipment: 'Dumbbells',
        difficulty: 'beginner',
        instructions:
          'Keep knees softly bent and dumbbells gliding close to thighs. Hinge hips straight back until a deep hamstring stretch just below knees, then drive hips forward.',
        mistakes: 'Rounding lumbar spine, turning it into a squat, drifting weights away from shins.',
        subs: ['Barbell Romanian Deadlift', 'Seated Leg Curl', 'Lying Leg Curl'],
        rest: 120,
      },
      {
        slug: 'overhead-db-press',
        name: 'Seated Dumbbell Shoulder Press',
        name_fa: 'پرس سرشانه دمبل نشسته',
        primary_muscle: 'Shoulders',
        secondary: ['Triceps'],
        equipment: 'Dumbbells & Bench',
        difficulty: 'beginner',
        instructions:
          'Set bench to ~80 degrees, keep elbows slightly forward in the scapular plane (~30°), press smoothly overhead without hyperextending lower back.',
        mistakes: 'Flaring elbows completely sideways, arching lower back off pad, cutting range short.',
        subs: ['Machine Shoulder Press', 'Standing Barbell Overhead Press', 'Landmine Press'],
        rest: 120,
      },
      {
        slug: 'seated-cable-row',
        name: 'Seated Cable Row',
        name_fa: 'قایقی سیم‌کش نشسته',
        primary_muscle: 'Back',
        secondary: ['Biceps', 'Rear Delts'],
        equipment: 'Cable Row Machine',
        difficulty: 'beginner',
        instructions:
          'Keep torso tall, allow slight controlled protraction on the stretch, then pull handle toward lower ribs while squeezing shoulder blades together.',
        mistakes: 'Using lower back momentum to jerk weight, shrugging traps up.',
        subs: ['Chest-Supported Machine Row', 'One-Arm Dumbbell Row', 'Barbell Bent-Over Row'],
        rest: 120,
      },
      {
        slug: 'leg-press',
        name: '45° Leg Press',
        name_fa: 'پرس پا ۴۵ درجه',
        primary_muscle: 'Quads',
        secondary: ['Glutes'],
        equipment: 'Leg Press Machine',
        difficulty: 'beginner',
        instructions:
          'Place feet shoulder-width in middle-low platform. Lower sled deeply without letting lower back peel off pad, press smoothly without locking knees aggressively.',
        mistakes: 'Lower back rounding off pad at bottom, half-repping excessive load.',
        subs: ['Barbell Back Squat', 'Bulgarian Split Squat', 'Hack Squat Machine'],
        rest: 150,
      },
      {
        slug: 'incline-db-press',
        name: 'Incline Dumbbell Press (30°)',
        name_fa: 'پرس بالا سینه دمبل',
        primary_muscle: 'Chest',
        secondary: ['Shoulders', 'Triceps'],
        equipment: 'Dumbbells & Incline Bench',
        difficulty: 'beginner',
        instructions:
          'Set bench to 30 degrees. Lower dumbbells wide and deep toward upper chest with elbows at ~45°, press upward in a controlled arc.',
        mistakes: 'Setting incline too steep (>45°), bouncing at bottom.',
        subs: ['Barbell Bench Press', 'Incline Machine Chest Press', 'Cable Chest Fly'],
        rest: 120,
      },
      {
        slug: 'lateral-raise',
        name: 'Dumbbell Lateral Raise',
        name_fa: 'نشر جانب دمبل',
        primary_muscle: 'Shoulders',
        secondary: [],
        equipment: 'Dumbbells',
        difficulty: 'beginner',
        instructions:
          'Stand tall with slight forward lean, raise dumbbells slightly in front of the torso to shoulder height leading with elbows, pause briefly, lower over 2 seconds.',
        mistakes: 'Swinging hips, lifting above shoulder height with traps.',
        subs: ['Cable Lateral Raise', 'Machine Lateral Raise'],
        rest: 75,
      },
      {
        slug: 'seated-leg-curl',
        name: 'Seated Leg Curl',
        name_fa: 'پشت پا دستگاه نشسته',
        primary_muscle: 'Hamstrings',
        secondary: ['Calves'],
        equipment: 'Leg Curl Machine',
        difficulty: 'beginner',
        instructions:
          'Lock lap pad snug over thighs. Drive heels back and down through full knee flexion, hold 1 second at peak contraction, return slowly.',
        mistakes: 'Lifting hips from seat, rushing the eccentric phase.',
        subs: ['Lying Leg Curl', 'Dumbbell Romanian Deadlift'],
        rest: 90,
      },
      {
        slug: 'cable-triceps-pushdown',
        name: 'Rope Triceps Pushdown',
        name_fa: 'پشت بازو سیم‌کش طنابی',
        primary_muscle: 'Triceps',
        secondary: [],
        equipment: 'Cable Machine & Rope',
        difficulty: 'beginner',
        instructions:
          'Pin upper arms firmly by your ribs, extend elbows fully while splitting the rope ends apart at the bottom, control upward until forearms pass parallel.',
        mistakes: 'Swinging elbows forward, leaning body weight over the rope.',
        subs: ['Overhead Cable Triceps Extension', 'Dumbbell Skull Crushers'],
        rest: 75,
      },
      {
        slug: 'incline-db-curl',
        name: 'Dumbbell Biceps Curl',
        name_fa: 'جلو بازو دمبل ایستاده',
        primary_muscle: 'Biceps',
        secondary: ['Forearms'],
        equipment: 'Dumbbells',
        difficulty: 'beginner',
        instructions:
          'Keep elbows steady slightly in front of torso, curl dumbbells with palms supinated, squeeze at top, lower under 2–3s control.',
        mistakes: 'Rocking lower back, letting elbows drift far behind ribs.',
        subs: ['EZ-Bar Curl', 'Cable Biceps Curl', 'Hammer Curl'],
        rest: 75,
      },
      {
        slug: 'face-pull',
        name: 'Cable Face Pull',
        name_fa: 'فیس پول سیم‌کش',
        primary_muscle: 'Rear Delts',
        secondary: ['Back', 'Shoulders'],
        equipment: 'Cable Machine & Rope',
        difficulty: 'beginner',
        instructions:
          'Set pulley at upper chest height, pull rope toward forehead while externally rotating shoulders so hands finish beside ears.',
        mistakes: 'Using too much weight and leaning backward, pulling to chin with internal rotation.',
        subs: ['Reverse Pec Deck Fly', 'Rear Delt Dumbbell Fly'],
        rest: 75,
      },
      {
        slug: 'standing-calf-raise',
        name: 'Standing Calf Raise',
        name_fa: 'ساق پا ایستاده دستگاه',
        primary_muscle: 'Calves',
        secondary: [],
        equipment: 'Calf Raise Machine',
        difficulty: 'beginner',
        instructions:
          'Pause for 2 seconds in the full bottom stretch, rise cleanly onto balls of feet without bouncing.',
        mistakes: 'Bouncing out of the bottom stretch, short range of motion.',
        subs: ['Seated Calf Raise', 'Leg Press Calf Raise'],
        rest: 60,
      },
      {
        slug: 'cable-crunch',
        name: 'Kneeling Cable Crunch',
        name_fa: 'کرانچ سیم‌کش زانو زده',
        primary_muscle: 'Core',
        secondary: [],
        equipment: 'Cable Machine & Rope',
        difficulty: 'beginner',
        instructions:
          'Keep hips fixed over knees, flex thoracic and lumbar spine curling ribs down toward pelvis, exhale fully at peak contraction.',
        mistakes: 'Sitting back onto heels (hip hinging instead of spinal flexion).',
        subs: ['Hanging Knee Raise', 'Ab Wheel Rollout', 'Plank'],
        rest: 60,
      },
      {
        slug: 'chest-supported-row',
        name: 'Chest-Supported Machine Row',
        name_fa: 'زیربغل دستگاه تکیه‌دار',
        primary_muscle: 'Back',
        secondary: ['Biceps', 'Rear Delts'],
        equipment: 'Row Machine',
        difficulty: 'beginner',
        instructions:
          'Keep chest pressed against pad, pull handles back driving elbows past ribs, pause 1s, stretch forward slowly.',
        mistakes: 'Peeling chest off the pad to use momentum.',
        subs: ['Seated Cable Row', 'One-Arm Dumbbell Row'],
        rest: 120,
      },
    ];

    const insertEx = db.prepare(`
      INSERT INTO exercises (
        slug, name, name_fa, primary_muscle, secondary_muscles_json,
        equipment, difficulty, instructions, common_mistakes, substitutions_json, default_rest_sec
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const exIdBySlug = new Map<string, number>();
    for (const ex of exercisesSeed) {
      const r = insertEx.run(
        ex.slug,
        ex.name,
        ex.name_fa,
        ex.primary_muscle,
        JSON.stringify(ex.secondary),
        ex.equipment,
        ex.difficulty,
        ex.instructions,
        ex.mistakes,
        JSON.stringify(ex.subs),
        ex.rest
      );
      exIdBySlug.set(ex.slug, Number(r.lastInsertRowid));
    }

    // 4. Seed Active 3-Day Beginner Full Body Program (moderate, sustainable volume: 15-17 sets/session)
    const progRes = db
      .prepare(`
        INSERT INTO workout_programs (user_id, name, name_fa, structure, days_per_week, level, is_active, notes)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
      `)
      .run(
        userId,
        'Foundation Full Body 3x',
        'برنامه پایه فول‌بادی ۳ روزه',
        'full_body',
        3,
        'Returning Beginner',
        'Science-based 3-day full-body foundation designed for returning beginners: balanced stimulus across all major muscle groups with conservative recoverable volume (9–12 direct sets/muscle/week).'
      );
    const progId = Number(progRes.lastInsertRowid);

    const insertDay = db.prepare(`
      INSERT INTO program_days (program_id, day_index, name, name_fa, focus)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertProgEx = db.prepare(`
      INSERT INTO program_exercises (program_day_id, exercise_id, order_index, target_sets, rep_range_min, rep_range_max, target_rir, rest_sec)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const dayAId = Number(
      insertDay.run(progId, 1, 'Full Body A', 'فول‌بادی A', 'Horizontal Push · Quad Dominant · Vertical Pull').lastInsertRowid
    );
    const dayAExercises: [string, number, number, number, number, number][] = [
      ['barbell-bench-press', 3, 8, 12, 2, 150],
      ['goblet-squat', 3, 8, 10, 2, 150],
      ['lat-pulldown', 3, 10, 12, 2, 120],
      ['seated-leg-curl', 3, 10, 15, 2, 90],
      ['lateral-raise', 3, 12, 15, 1, 75],
      ['cable-crunch', 2, 12, 15, 2, 60],
    ];
    dayAExercises.forEach(([slug, sets, minR, maxR, rir, rest], idx) => {
      insertProgEx.run(dayAId, exIdBySlug.get(slug)!, idx + 1, sets, minR, maxR, rir, rest);
    });

    const dayBId = Number(
      insertDay.run(progId, 2, 'Full Body B', 'فول‌بادی B', 'Hip Hinge · Vertical Push · Horizontal Pull').lastInsertRowid
    );
    const dayBExercises: [string, number, number, number, number, number][] = [
      ['romanian-deadlift', 3, 8, 12, 2, 120],
      ['overhead-db-press', 3, 8, 12, 2, 120],
      ['seated-cable-row', 3, 10, 12, 2, 120],
      ['leg-press', 3, 10, 12, 2, 150],
      ['incline-db-curl', 2, 10, 15, 1, 75],
      ['cable-triceps-pushdown', 2, 10, 15, 1, 75],
    ];
    dayBExercises.forEach(([slug, sets, minR, maxR, rir, rest], idx) => {
      insertProgEx.run(dayBId, exIdBySlug.get(slug)!, idx + 1, sets, minR, maxR, rir, rest);
    });

    const dayCId = Number(
      insertDay.run(progId, 3, 'Full Body C', 'فول‌بادی C', 'Incline Push · Posterior Chain · Upper Back & Symmetry').lastInsertRowid
    );
    const dayCExercises: [string, number, number, number, number, number][] = [
      ['incline-db-press', 3, 8, 12, 2, 120],
      ['chest-supported-row', 3, 10, 12, 2, 120],
      ['leg-press', 3, 10, 12, 2, 150],
      ['face-pull', 3, 12, 15, 2, 75],
      ['lateral-raise', 2, 12, 15, 1, 75],
      ['standing-calf-raise', 3, 12, 15, 1, 60],
    ];
    dayCExercises.forEach(([slug, sets, minR, maxR, rir, rest], idx) => {
      insertProgEx.run(dayCId, exIdBySlug.get(slug)!, idx + 1, sets, minR, maxR, rir, rest);
    });

    // Also seed an inactive 4-Day Upper/Lower template for future expansion
    const ulRes = db
      .prepare(`
        INSERT INTO workout_programs (user_id, name, name_fa, structure, days_per_week, level, is_active, notes)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
      `)
      .run(
        userId,
        'Upper / Lower Hypertrophy 4x',
        'بالاتنه / پایین‌تنه ۴ روزه',
        'upper_lower',
        4,
        'Intermediate Progression',
        'Next-stage 4-day split once 3-day Full Body adaptation is complete (after 8–12 consistent weeks).'
      );
    const ulId = Number(ulRes.lastInsertRowid);
    const ulUpper = Number(insertDay.run(ulId, 1, 'Upper A', 'بالاتنه A', 'Chest · Back · Delts').lastInsertRowid);
    const ulLower = Number(insertDay.run(ulId, 2, 'Lower A', 'پایین‌تنه A', 'Quads · Hamstrings · Calves').lastInsertRowid);
    insertProgEx.run(ulUpper, exIdBySlug.get('barbell-bench-press')!, 1, 3, 8, 10, 2, 150);
    insertProgEx.run(ulUpper, exIdBySlug.get('seated-cable-row')!, 2, 3, 8, 12, 2, 120);
    insertProgEx.run(ulUpper, exIdBySlug.get('overhead-db-press')!, 3, 3, 8, 12, 2, 120);
    insertProgEx.run(ulUpper, exIdBySlug.get('lat-pulldown')!, 4, 3, 10, 12, 2, 120);
    insertProgEx.run(ulLower, exIdBySlug.get('goblet-squat')!, 1, 3, 8, 10, 2, 150);
    insertProgEx.run(ulLower, exIdBySlug.get('romanian-deadlift')!, 2, 3, 8, 12, 2, 120);
    insertProgEx.run(ulLower, exIdBySlug.get('seated-leg-curl')!, 3, 3, 10, 15, 2, 90);
    insertProgEx.run(ulLower, exIdBySlug.get('standing-calf-raise')!, 4, 3, 12, 15, 1, 60);

    // 5. Seed Historical Workout Sessions (past 3 weeks) so Progressive Overload & Charts work immediately
    const insertSession = db.prepare(`
      INSERT INTO workout_sessions (user_id, program_id, program_day_id, day_name, session_date, duration_min, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'completed', ?)
    `);
    const insertSet = db.prepare(`
      INSERT INTO exercise_sets (session_id, exercise_id, set_number, weight_kg, reps, rir, rest_sec)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const historicalSessions: {
      daysAgo: number;
      dayId: number;
      dayName: string;
      duration: number;
      sets: [string, number, number, number, number][];
    }[] = [
      {
        daysAgo: 19,
        dayId: dayAId,
        dayName: 'Full Body A',
        duration: 52,
        sets: [
          ['barbell-bench-press', 1, 35, 12, 2],
          ['barbell-bench-press', 2, 35, 11, 2],
          ['barbell-bench-press', 3, 35, 10, 2],
          ['goblet-squat', 1, 45, 10, 2],
          ['goblet-squat', 2, 45, 9, 2],
          ['goblet-squat', 3, 45, 9, 2],
          ['lat-pulldown', 1, 40, 12, 2],
          ['lat-pulldown', 2, 40, 11, 2],
          ['lat-pulldown', 3, 40, 10, 1],
          ['lateral-raise', 1, 6, 13, 2],
          ['lateral-raise', 2, 6, 12, 1],
        ],
      },
      {
        daysAgo: 16,
        dayId: dayBId,
        dayName: 'Full Body B',
        duration: 49,
        sets: [
          ['romanian-deadlift', 1, 32, 10, 2],
          ['romanian-deadlift', 2, 32, 10, 2],
          ['romanian-deadlift', 3, 32, 10, 2],
          ['overhead-db-press', 1, 24, 10, 2],
          ['overhead-db-press', 2, 24, 9, 2],
          ['overhead-db-press', 3, 24, 9, 1],
          ['seated-cable-row', 1, 40, 11, 2],
          ['seated-cable-row', 2, 40, 11, 2],
          ['seated-cable-row', 3, 40, 10, 1],
          ['leg-press', 1, 90, 11, 2],
          ['leg-press', 2, 90, 11, 2],
          ['leg-press', 3, 90, 10, 2],
        ],
      },
      {
        daysAgo: 12,
        dayId: dayAId,
        dayName: 'Full Body A',
        duration: 54,
        sets: [
          ['barbell-bench-press', 1, 37.5, 12, 2],
          ['barbell-bench-press', 2, 37.5, 12, 2],
          ['barbell-bench-press', 3, 37.5, 11, 1],
          ['goblet-squat', 1, 50, 9, 2],
          ['goblet-squat', 2, 50, 9, 2],
          ['goblet-squat', 3, 50, 8, 2],
          ['lat-pulldown', 1, 45, 11, 2],
          ['lat-pulldown', 2, 45, 10, 2],
          ['lat-pulldown', 3, 45, 10, 1],
          ['seated-leg-curl', 1, 35, 12, 2],
          ['seated-leg-curl', 2, 35, 12, 2],
          ['seated-leg-curl', 3, 35, 11, 1],
        ],
      },
      {
        daysAgo: 9,
        dayId: dayCId,
        dayName: 'Full Body C',
        duration: 50,
        sets: [
          ['incline-db-press', 1, 28, 11, 2],
          ['incline-db-press', 2, 28, 10, 2],
          ['incline-db-press', 3, 28, 10, 1],
          ['chest-supported-row', 1, 40, 12, 2],
          ['chest-supported-row', 2, 40, 11, 2],
          ['chest-supported-row', 3, 40, 11, 1],
          ['leg-press', 1, 100, 12, 2],
          ['leg-press', 2, 100, 11, 2],
          ['leg-press', 3, 100, 11, 2],
          ['face-pull', 1, 17.5, 15, 2],
          ['face-pull', 2, 17.5, 14, 2],
          ['face-pull', 3, 17.5, 14, 2],
        ],
      },
      {
        daysAgo: 5,
        dayId: dayAId,
        dayName: 'Full Body A',
        duration: 55,
        sets: [
          // Matches the exact Bench Press progression example: 40kg x 12, 11, 10!
          ['barbell-bench-press', 1, 40, 12, 2],
          ['barbell-bench-press', 2, 40, 11, 2],
          ['barbell-bench-press', 3, 40, 10, 1],
          ['goblet-squat', 1, 52.5, 10, 2],
          ['goblet-squat', 2, 52.5, 10, 2],
          ['goblet-squat', 3, 52.5, 10, 2],
          ['lat-pulldown', 1, 45, 12, 2],
          ['lat-pulldown', 2, 45, 11, 2],
          ['lat-pulldown', 3, 45, 11, 1],
          ['seated-leg-curl', 1, 37.5, 13, 2],
          ['seated-leg-curl', 2, 37.5, 12, 2],
          ['seated-leg-curl', 3, 37.5, 12, 1],
          ['lateral-raise', 1, 7, 13, 2],
          ['lateral-raise', 2, 7, 13, 1],
          ['lateral-raise', 3, 7, 12, 1],
        ],
      },
      {
        daysAgo: 2,
        dayId: dayBId,
        dayName: 'Full Body B',
        duration: 51,
        sets: [
          ['romanian-deadlift', 1, 36, 11, 2],
          ['romanian-deadlift', 2, 36, 11, 2],
          ['romanian-deadlift', 3, 36, 10, 2],
          ['overhead-db-press', 1, 26, 11, 2],
          ['overhead-db-press', 2, 26, 10, 2],
          ['overhead-db-press', 3, 26, 9, 1],
          ['seated-cable-row', 1, 45, 12, 2],
          ['seated-cable-row', 2, 45, 11, 2],
          ['seated-cable-row', 3, 45, 10, 1],
          ['leg-press', 1, 110, 11, 2],
          ['leg-press', 2, 110, 11, 2],
          ['leg-press', 3, 110, 10, 2],
          ['incline-db-curl', 1, 20, 12, 2],
          ['incline-db-curl', 2, 20, 11, 1],
          ['cable-triceps-pushdown', 1, 20, 13, 2],
          ['cable-triceps-pushdown', 2, 20, 12, 1],
        ],
      },
    ];

    for (const hs of historicalSessions) {
      const sRes = insertSession.run(
        userId,
        progId,
        hs.dayId,
        hs.dayName,
        isoDateDaysAgo(hs.daysAgo),
        hs.duration,
        'Completed with controlled tempo'
      );
      const sId = Number(sRes.lastInsertRowid);
      for (const [slug, setNum, weight, reps, rir] of hs.sets) {
        insertSet.run(sId, exIdBySlug.get(slug)!, setNum, weight, reps, rir, 120);
      }
    }

    // 6. Seed Body Measurements (ending at exact 94.0 kg initial profile weight, with subtle waist improvement!)
    const insertMeas = db.prepare(`
      INSERT INTO body_measurements (
        user_id, recorded_date, weight_kg, waist_cm, chest_cm, arm_cm, thigh_cm, hip_cm, neck_cm, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const measHistory = [
      [21, 94.8, 99.5, 104.0, 35.0, 61.0, 103.5, 39.5, 'Baseline onboarding check-in'],
      [14, 94.5, 98.8, 104.2, 35.1, 61.1, 103.2, 39.5, 'Week 2 morning fasted weigh-in'],
      [7, 94.2, 98.2, 104.4, 35.3, 61.2, 102.8, 39.4, 'Week 3 morning fasted weigh-in'],
      [1, 94.0, 97.6, 104.6, 35.5, 61.4, 102.5, 39.4, 'Current baseline — waist trending down while lifts rise'],
    ] as const;
    for (const [daysAgo, wt, waist, chest, arm, thigh, hip, neck, note] of measHistory) {
      insertMeas.run(userId, isoDateDaysAgo(daysAgo), wt, waist, chest, arm, thigh, hip, neck, note);
    }

    // 7. Seed Persian & International Food Database (explicit Raw vs Cooked + Market Prices)
    const foodsSeed: {
      name: string;
      name_fa: string;
      category: string;
      origin: 'persian' | 'international';
      state: 'raw' | 'cooked' | 'prepared';
      kcal: number;
      p: number;
      c: number;
      f: number;
      fib: number;
      defG: number;
      unit: string;
      unit_fa: string;
      priceKg: number;
      supplier: string;
      isEst: number;
    }[] = [
      {
        name: 'Chicken Breast (Raw, Skinless)',
        name_fa: 'سینه مرغ خام (بدون پوست)',
        category: 'protein',
        origin: 'international',
        state: 'raw',
        kcal: 120,
        p: 22.5,
        c: 0,
        f: 2.6,
        fib: 0,
        defG: 200,
        unit: 'serving',
        unit_fa: 'پرس خام',
        priceKg: 5.2,
        supplier: 'Local Poultry Market',
        isEst: 0,
      },
      {
        name: 'Chicken Breast (Cooked, Grilled)',
        name_fa: 'سینه مرغ پخته (گریل‌شده)',
        category: 'protein',
        origin: 'international',
        state: 'cooked',
        kcal: 165,
        p: 31.0,
        c: 0,
        f: 3.6,
        fib: 0,
        defG: 160,
        unit: 'palm',
        unit_fa: 'کف دست',
        priceKg: 7.1,
        supplier: 'Cooked Equivalent (~73% yield)',
        isEst: 0,
      },
      {
        name: 'Iranian White Rice (Raw, Dry)',
        name_fa: 'برنج سفید ایرانی (خام / خشک)',
        category: 'grains',
        origin: 'persian',
        state: 'raw',
        kcal: 360,
        p: 7.1,
        c: 79.0,
        f: 0.7,
        fib: 1.3,
        defG: 80,
        unit: 'cup',
        unit_fa: 'پیمانه خام',
        priceKg: 3.2,
        supplier: 'Local Grocer',
        isEst: 0,
      },
      {
        name: 'Iranian White Rice (Cooked, Kateh)',
        name_fa: 'برنج سفید ایرانی پخته (کته کم‌روغن)',
        category: 'grains',
        origin: 'persian',
        state: 'cooked',
        kcal: 130,
        p: 2.7,
        c: 28.2,
        f: 0.4,
        fib: 0.4,
        defG: 200,
        unit: 'plate',
        unit_fa: 'بشقاب متوسط',
        priceKg: 1.25,
        supplier: 'Cooked Yield (~2.6x)',
        isEst: 0,
      },
      {
        name: 'Sangak Bread (Whole Wheat)',
        name_fa: 'نان سنگک سبوس‌دار',
        category: 'grains',
        origin: 'persian',
        state: 'prepared',
        kcal: 258,
        p: 9.2,
        c: 51.5,
        f: 1.5,
        fib: 5.8,
        defG: 90,
        unit: 'palm',
        unit_fa: 'کف دست',
        priceKg: 1.1,
        supplier: 'Neighborhood Bakery',
        isEst: 0,
      },
      {
        name: 'Barbari Bread',
        name_fa: 'نان بربری',
        category: 'grains',
        origin: 'persian',
        state: 'prepared',
        kcal: 274,
        p: 8.8,
        c: 55.2,
        f: 1.8,
        fib: 3.2,
        defG: 85,
        unit: 'palm',
        unit_fa: 'کف دست',
        priceKg: 1.15,
        supplier: 'Neighborhood Bakery',
        isEst: 0,
      },
      {
        name: 'Whole Eggs (Boiled / Cooked)',
        name_fa: 'تخم‌مرغ کامل آب‌پز',
        category: 'protein',
        origin: 'international',
        state: 'cooked',
        kcal: 155,
        p: 12.6,
        c: 1.1,
        f: 10.6,
        fib: 0,
        defG: 180,
        unit: 'piece',
        unit_fa: 'عدد (۶۰ گرم)',
        priceKg: 3.4,
        supplier: 'Local Market',
        isEst: 0,
      },
      {
        name: 'Egg Whites (Cooked)',
        name_fa: 'سفیده تخم‌مرغ پخته',
        category: 'protein',
        origin: 'international',
        state: 'cooked',
        kcal: 52,
        p: 10.9,
        c: 0.7,
        f: 0.2,
        fib: 0,
        defG: 150,
        unit: 'piece',
        unit_fa: 'سفیده',
        priceKg: 4.5,
        supplier: 'Local Market',
        isEst: 1,
      },
      {
        name: 'Strained Yogurt (Mast Chekideh, Low-Fat)',
        name_fa: 'ماست چکیده کم‌چرب (یونانی)',
        category: 'dairy',
        origin: 'persian',
        state: 'prepared',
        kcal: 73,
        p: 9.5,
        c: 4.1,
        f: 2.0,
        fib: 0,
        defG: 180,
        unit: 'bowl',
        unit_fa: 'کاسه',
        priceKg: 2.8,
        supplier: 'Dairy Shop',
        isEst: 0,
      },
      {
        name: 'Plain Low-Fat Yogurt (Mast)',
        name_fa: 'ماست معمولی کم‌چرب',
        category: 'dairy',
        origin: 'persian',
        state: 'prepared',
        kcal: 61,
        p: 4.3,
        c: 6.2,
        f: 1.6,
        fib: 0,
        defG: 200,
        unit: 'bowl',
        unit_fa: 'کاسه',
        priceKg: 1.6,
        supplier: 'Dairy Shop',
        isEst: 0,
      },
      {
        name: 'Lentils (Raw, Dry Adas)',
        name_fa: 'عدس خام (خشک)',
        category: 'legumes',
        origin: 'persian',
        state: 'raw',
        kcal: 352,
        p: 24.6,
        c: 63.4,
        f: 1.1,
        fib: 10.7,
        defG: 60,
        unit: 'serving',
        unit_fa: 'پیمانه خام',
        priceKg: 2.4,
        supplier: 'Local Grocer',
        isEst: 0,
      },
      {
        name: 'Lentils (Cooked, Adasi / Boiled)',
        name_fa: 'عدس پخته (عدسی کم‌روغن)',
        category: 'legumes',
        origin: 'persian',
        state: 'cooked',
        kcal: 116,
        p: 9.0,
        c: 20.1,
        f: 0.4,
        fib: 7.9,
        defG: 180,
        unit: 'bowl',
        unit_fa: 'کاسه',
        priceKg: 1.0,
        supplier: 'Cooked Yield (~2.5x)',
        isEst: 0,
      },
      {
        name: 'Red Kidney Beans (Cooked, Lubia)',
        name_fa: 'لوبیا قرمز پخته',
        category: 'legumes',
        origin: 'persian',
        state: 'cooked',
        kcal: 127,
        p: 8.7,
        c: 22.8,
        f: 0.5,
        fib: 6.4,
        defG: 150,
        unit: 'bowl',
        unit_fa: 'کاسه',
        priceKg: 1.2,
        supplier: 'Local Grocer',
        isEst: 0,
      },
      {
        name: 'Lean Beef Sirloin (Raw)',
        name_fa: 'گوشت گوساله کم‌چرب (خام)',
        category: 'protein',
        origin: 'international',
        state: 'raw',
        kcal: 143,
        p: 21.8,
        c: 0,
        f: 5.5,
        fib: 0,
        defG: 180,
        unit: 'serving',
        unit_fa: 'پرس خام',
        priceKg: 12.5,
        supplier: 'Butcher',
        isEst: 0,
      },
      {
        name: 'Lean Beef (Cooked, Braised/Grilled)',
        name_fa: 'گوشت گوساله پخته کم‌چرب',
        category: 'protein',
        origin: 'international',
        state: 'cooked',
        kcal: 201,
        p: 29.4,
        c: 0,
        f: 8.4,
        fib: 0,
        defG: 150,
        unit: 'palm',
        unit_fa: 'کف دست',
        priceKg: 17.0,
        supplier: 'Butcher (Cooked Yield)',
        isEst: 0,
      },
      {
        name: 'Potato (Raw)',
        name_fa: 'سیب‌زمینی خام',
        category: 'grains',
        origin: 'international',
        state: 'raw',
        kcal: 77,
        p: 2.0,
        c: 17.5,
        f: 0.1,
        fib: 2.2,
        defG: 200,
        unit: 'piece',
        unit_fa: 'عدد متوسط',
        priceKg: 0.9,
        supplier: 'Produce Market',
        isEst: 0,
      },
      {
        name: 'Potato (Boiled / Baked)',
        name_fa: 'سیب‌زمینی آب‌پز / تنوری',
        category: 'grains',
        origin: 'international',
        state: 'cooked',
        kcal: 87,
        p: 1.9,
        c: 20.1,
        f: 0.1,
        fib: 1.8,
        defG: 220,
        unit: 'piece',
        unit_fa: 'عدد متوسط',
        priceKg: 0.95,
        supplier: 'Produce Market',
        isEst: 0,
      },
      {
        name: 'Canned Tuna in Water (Drained)',
        name_fa: 'تن ماهی در آب‌نمک (بدون روغن)',
        category: 'protein',
        origin: 'international',
        state: 'prepared',
        kcal: 116,
        p: 25.5,
        c: 0,
        f: 0.8,
        fib: 0,
        defG: 130,
        unit: 'serving',
        unit_fa: 'قوطی آبکش‌شده',
        priceKg: 9.2,
        supplier: 'Supermarket',
        isEst: 0,
      },
      {
        name: 'Roasted Peanuts (Unsalted)',
        name_fa: 'بادام‌زمینی بو داده بدون نمک',
        category: 'fats',
        origin: 'international',
        state: 'prepared',
        kcal: 585,
        p: 23.7,
        c: 21.5,
        f: 49.7,
        fib: 8.0,
        defG: 30,
        unit: 'tablespoon',
        unit_fa: 'قاشق غذاخوری',
        priceKg: 4.8,
        supplier: 'Nut Shop',
        isEst: 1,
      },
      {
        name: 'Rolled Oats (Dry)',
        name_fa: 'جو دوسر پرک (خشک)',
        category: 'grains',
        origin: 'international',
        state: 'raw',
        kcal: 389,
        p: 16.9,
        c: 66.3,
        f: 6.9,
        fib: 10.6,
        defG: 60,
        unit: 'tablespoon',
        unit_fa: 'قاشق غذاخوری',
        priceKg: 2.9,
        supplier: 'Supermarket',
        isEst: 0,
      },
      {
        name: 'Whey Protein Concentrate',
        name_fa: 'پروتئین وی کنسانتره',
        category: 'protein',
        origin: 'international',
        state: 'prepared',
        kcal: 395,
        p: 78.0,
        c: 7.5,
        f: 5.5,
        fib: 0,
        defG: 32,
        unit: 'serving',
        unit_fa: 'اسکوپ (۳۲ گرم)',
        priceKg: 28.0,
        supplier: 'Supplement Store',
        isEst: 1,
      },
      {
        name: 'Low-Fat White Cheese (Panir)',
        name_fa: 'پنیر سفید کم‌چرب ایرانی',
        category: 'dairy',
        origin: 'persian',
        state: 'prepared',
        kcal: 205,
        p: 16.0,
        c: 2.5,
        f: 14.5,
        fib: 0,
        defG: 45,
        unit: 'slice',
        unit_fa: 'قوطی کبریت',
        priceKg: 5.2,
        supplier: 'Dairy Shop',
        isEst: 0,
      },
      {
        name: 'Ghormeh Sabzi Stew (Moderate Oil)',
        name_fa: 'خورشت قورمه‌سبزی (کم‌روغن)',
        category: 'persian_dish',
        origin: 'persian',
        state: 'cooked',
        kcal: 148,
        p: 9.8,
        c: 7.4,
        f: 8.9,
        fib: 2.8,
        defG: 220,
        unit: 'bowl',
        unit_fa: 'کاسه خورشت',
        priceKg: 6.4,
        supplier: 'Home-Cooked Estimate',
        isEst: 1,
      },
      {
        name: 'Gheymeh Stew (Split Pea & Beef)',
        name_fa: 'خورشت قیمه (لپه و گوشت)',
        category: 'persian_dish',
        origin: 'persian',
        state: 'cooked',
        kcal: 156,
        p: 10.4,
        c: 11.8,
        f: 7.5,
        fib: 2.5,
        defG: 220,
        unit: 'bowl',
        unit_fa: 'کاسه خورشت',
        priceKg: 6.2,
        supplier: 'Home-Cooked Estimate',
        isEst: 1,
      },
      {
        name: 'Zereshk Polo ba Morgh (Chicken & Barberry Rice)',
        name_fa: 'زرشک‌پلو با مرغ',
        category: 'persian_dish',
        origin: 'persian',
        state: 'cooked',
        kcal: 168,
        p: 13.8,
        c: 20.5,
        f: 3.4,
        fib: 0.9,
        defG: 350,
        unit: 'plate',
        unit_fa: 'بشقاب کامل',
        priceKg: 4.8,
        supplier: 'Home-Cooked Estimate',
        isEst: 1,
      },
      {
        name: 'Joojeh Kabab (Saffron Chicken Breast Skewer)',
        name_fa: 'جوجه‌کباب سینه زعفرانی',
        category: 'persian_dish',
        origin: 'persian',
        state: 'cooked',
        kcal: 178,
        p: 29.5,
        c: 1.5,
        f: 5.6,
        fib: 0,
        defG: 200,
        unit: 'serving',
        unit_fa: 'سیخ جوجه‌کباب',
        priceKg: 8.5,
        supplier: 'Home / Grill Estimate',
        isEst: 1,
      },
      {
        name: 'Kabab Koobideh (Minced Beef/Lamb)',
        name_fa: 'کباب کوبیده',
        category: 'persian_dish',
        origin: 'persian',
        state: 'cooked',
        kcal: 262,
        p: 18.2,
        c: 2.4,
        f: 19.8,
        fib: 0.3,
        defG: 120,
        unit: 'serving',
        unit_fa: 'سیخ کوبیده',
        priceKg: 13.5,
        supplier: 'Grill Estimate',
        isEst: 1,
      },
      {
        name: 'Shirazi Salad & Fresh Herbs',
        name_fa: 'سالاد شیرازی و سبزی خوردن',
        category: 'produce',
        origin: 'persian',
        state: 'raw',
        kcal: 24,
        p: 1.1,
        c: 4.8,
        f: 0.2,
        fib: 1.5,
        defG: 150,
        unit: 'bowl',
        unit_fa: 'کاسه',
        priceKg: 1.1,
        supplier: 'Produce Market',
        isEst: 0,
      },
      {
        name: 'Banana',
        name_fa: 'موز',
        category: 'produce',
        origin: 'international',
        state: 'raw',
        kcal: 89,
        p: 1.1,
        c: 22.8,
        f: 0.3,
        fib: 2.6,
        defG: 118,
        unit: 'piece',
        unit_fa: 'عدد متوسط',
        priceKg: 1.8,
        supplier: 'Produce Market',
        isEst: 0,
      },
      {
        name: 'Extra Virgin Olive Oil',
        name_fa: 'روغن زیتون فرابکر',
        category: 'fats',
        origin: 'international',
        state: 'prepared',
        kcal: 884,
        p: 0,
        c: 0,
        f: 100.0,
        fib: 0,
        defG: 10,
        unit: 'tablespoon',
        unit_fa: 'قاشق غذاخوری',
        priceKg: 14.0,
        supplier: 'Supermarket',
        isEst: 1,
      },
    ];

    const insertFood = db.prepare(`
      INSERT INTO food_items (
        name, name_fa, category, origin, state, calories_per_100g, protein_per_100g,
        carbs_per_100g, fat_per_100g, fiber_per_100g, default_serving_g,
        household_unit, household_unit_fa, is_verified, is_custom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
    `);
    const insertPrice = db.prepare(`
      INSERT INTO food_prices (food_item_id, price_per_kg, currency, supplier_name, is_estimate)
      VALUES (?, ?, 'USD', ?, ?)
    `);

    const foodIdByName = new Map<string, number>();
    for (const f of foodsSeed) {
      const fr = insertFood.run(
        f.name,
        f.name_fa,
        f.category,
        f.origin,
        f.state,
        f.kcal,
        f.p,
        f.c,
        f.f,
        f.fib,
        f.defG,
        f.unit,
        f.unit_fa
      );
      const fid = Number(fr.lastInsertRowid);
      foodIdByName.set(f.name, fid);
      insertPrice.run(fid, f.priceKg, f.supplier, f.isEst);
    }

    // 8. Seed last 7 days of Meal Entries (including today's breakfast & lunch so Dashboard shows remaining calories & macros)
    const insertMeal = db.prepare(`
      INSERT INTO meal_entries (
        user_id, log_date, meal_slot, food_item_id, food_name, food_state,
        grams, household_qty, household_unit, calories, protein_g, carbs_g, fat_g, fiber_g, estimated_cost, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'database')
    `);

    const addFoodLog = (daysAgo: number, slot: string, foodName: string, grams: number) => {
      const f = foodsSeed.find((x) => x.name === foodName)!;
      const fid = foodIdByName.get(foodName)!;
      const factor = grams / 100;
      const cost = Math.round(((f.priceKg / 1000) * grams) * 100) / 100;
      insertMeal.run(
        userId,
        isoDateDaysAgo(daysAgo),
        slot,
        fid,
        f.name,
        f.state,
        grams,
        Math.round((grams / f.defG) * 10) / 10,
        f.unit,
        Math.round(f.kcal * factor),
        Math.round(f.p * factor * 10) / 10,
        Math.round(f.c * factor * 10) / 10,
        Math.round(f.f * factor * 10) / 10,
        Math.round(f.fib * factor * 10) / 10,
        cost
      );
    };

    // Past 6 completed days
    for (let d = 6; d >= 1; d--) {
      addFoodLog(d, 'breakfast', 'Whole Eggs (Boiled / Cooked)', 180);
      addFoodLog(d, 'breakfast', 'Sangak Bread (Whole Wheat)', 90);
      addFoodLog(d, 'lunch', 'Chicken Breast (Cooked, Grilled)', 200);
      addFoodLog(d, 'lunch', 'Iranian White Rice (Cooked, Kateh)', 240);
      addFoodLog(d, 'lunch', 'Strained Yogurt (Mast Chekideh, Low-Fat)', 150);
      addFoodLog(d, 'dinner', d % 2 === 0 ? 'Canned Tuna in Water (Drained)' : 'Lentils (Cooked, Adasi / Boiled)', d % 2 === 0 ? 150 : 220);
      addFoodLog(d, 'dinner', 'Potato (Boiled / Baked)', 220);
      addFoodLog(d, 'snack', 'Whey Protein Concentrate', 32);
      addFoodLog(d, 'snack', 'Banana', 118);
    }

    // Today's partial log (breakfast + lunch logged; dinner still remaining!)
    addFoodLog(0, 'breakfast', 'Whole Eggs (Boiled / Cooked)', 180);
    addFoodLog(0, 'breakfast', 'Sangak Bread (Whole Wheat)', 90);
    addFoodLog(0, 'breakfast', 'Strained Yogurt (Mast Chekideh, Low-Fat)', 120);
    addFoodLog(0, 'lunch', 'Joojeh Kabab (Saffron Chicken Breast Skewer)', 200);
    addFoodLog(0, 'lunch', 'Iranian White Rice (Cooked, Kateh)', 200);
    addFoodLog(0, 'lunch', 'Shirazi Salad & Fresh Herbs', 150);

    // 9. Seed 10 days of Recovery & Lifestyle Logs
    const insertRec = db.prepare(`
      INSERT INTO recovery_logs (
        user_id, log_date, sleep_hours, sleep_quality, steps, water_ml,
        soreness, fatigue, energy, readiness_score, is_rest_day, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const recSeed = [
      [9, 7.2, 7, 6400, 2800, 4, 4, 7, 76, 0, 'Good session energy'],
      [8, 7.8, 8, 7200, 3100, 5, 4, 8, 81, 1, 'Active recovery walk'],
      [7, 6.8, 6, 5900, 2600, 4, 5, 6, 71, 1, 'Slightly late bedtime'],
      [6, 7.5, 8, 7800, 3200, 3, 4, 8, 82, 0, 'Strong squat control'],
      [5, 7.4, 7, 6800, 3000, 4, 4, 7, 78, 0, 'Bench 40kg felt crisp'],
      [4, 8.0, 8, 8100, 3300, 4, 3, 8, 85, 1, 'Full rest day'],
      [3, 7.1, 7, 6500, 2900, 3, 4, 7, 77, 1, 'Steady energy'],
      [2, 7.6, 8, 7900, 3150, 4, 4, 8, 80, 0, 'Solid RDL & row session'],
      [1, 7.3, 7, 7100, 3050, 4, 4, 7, 79, 1, 'Mild hamstring soreness'],
      [0, 7.6, 8, 5400, 2000, 3, 3, 8, 83, 0, 'Ready for Full Body A'],
    ] as const;
    for (const [d, sleep, sq, steps, water, sore, fat, energy, ready, rest, note] of recSeed) {
      insertRec.run(userId, isoDateDaysAgo(d), sleep, sq, steps, water, sore, fat, energy, ready, rest, note);
    }

    // 10. Seed Optional User-Tracked Supplements (never auto-prescribed)
    const insertSupp = db.prepare(`
      INSERT INTO supplements (
        user_id, name, dosage, frequency, timing, start_date, estimated_monthly_cost, currency, is_active, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', 1, ?)
    `);
    const s1 = Number(
      insertSupp.run(
        userId,
        'Creatine Monohydrate',
        '5 g',
        'Daily',
        'Post-workout or with lunch',
        isoDateDaysAgo(21),
        12,
        'User-tracked staple; ensure consistent daily hydration.'
      ).lastInsertRowid
    );
    insertSupp.run(
      userId,
      'Whey Protein Concentrate',
      '1 scoop (32g)',
      'As needed for protein target',
      'Post-workout or snack',
      isoDateDaysAgo(21),
      28,
      'Convenience protein source when whole-food intake falls short.'
    );
    insertSupp.run(
      userId,
      'Vitamin D3',
      '2000 IU',
      'Daily',
      'With breakfast (fat-containing meal)',
      isoDateDaysAgo(14),
      6,
      'User-logged personal supplement (verify levels via lab work with a physician).'
    );
    insertSupp.run(
      userId,
      'Omega-3 Fish Oil',
      '2000 mg (EPA/DHA)',
      'Daily',
      'With dinner',
      isoDateDaysAgo(14),
      11,
      'User-logged personal supplement.'
    );
    db.prepare(`INSERT INTO supplement_logs (supplement_id, log_date, taken) VALUES (?, ?, 1)`).run(
      s1,
      isoDateDaysAgo(0)
    );

    // 11. Seed Notification Preferences
    const insertNotif = db.prepare(`
      INSERT INTO notification_preferences (user_id, pref_key, label, label_fa, enabled, reminder_time, frequency)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const notifs = [
      ['workout_session', 'Workout Session', 'جلسه تمرین', 1, '17:30', 'Mon / Wed / Fri'],
      ['meal_logging', 'Meal Logging Check', 'ثبت وعده‌های غذایی', 1, '20:30', 'Daily'],
      ['water_intake', 'Hydration Reminder', 'یادآور آب روزانه', 1, '15:00', 'Daily'],
      ['sleep_schedule', 'Wind-Down & Sleep', 'برنامه خواب', 1, '23:00', 'Daily'],
      ['weekly_weighin', 'Morning Weigh-In & Waist', 'وزن‌کشی و دور کمر هفتگی', 1, '07:30', 'Weekly (Saturday)'],
      ['progress_photos', 'Monthly Progress Photos', 'عکس‌های پیشرفت ماهانه', 1, '08:00', 'Monthly (1st)'],
      ['weekly_review', 'AI Weekly Coach Review', 'گزارش هفتگی مربی هوش مصنوعی', 1, '19:00', 'Weekly (Friday)'],
    ] as const;
    for (const [k, en, fa, enabled, time, freq] of notifs) {
      insertNotif.run(userId, k, en, fa, enabled, time, freq);
    }

    // 12. Seed initial Coach Welcome Message
    db.prepare(`
      INSERT INTO ai_messages (user_id, role, content, tools_used_json)
      VALUES (?, 'assistant', ?, '["get_user_profile","get_workout_history","get_body_measurements"]')
    `).run(
      userId,
      'Welcome to Kinetix. I have loaded your profile (25y, 185 cm, 94.0 kg, returning beginner on your 3-day Full Body foundation) along with your recent measurements, training logs, and nutrition history.\n\nEarly trend highlight: your morning waist has tightened from 99.5 cm to 97.6 cm while Bench Press progressed from 35 kg to 40 kg × 12/11/10 — classic early body recomposition.\n\nAsk me anything about your next session targets, Persian meal macros, budget protein swaps, exercise technique, or request a full weekly review.'
    );
  });

  insertAll();
}
