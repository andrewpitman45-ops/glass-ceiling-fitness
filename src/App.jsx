import { lazy, Suspense, useRef, useState } from 'react'
import './App.css'
import Brand from './Brand'
import { parseWorkoutPlanText, mergeWorkoutPlan, cleanWorkoutProfile } from './workoutPlan'
import Nutrition from './Nutrition'
import WeightTracker from './WeightTracker'
import { ProfileForm } from './Profiles'
import { supabase } from './supabase'

const PokemonDex = lazy(() => import('./PokemonDex'))

const EMPTY_WEEKLY_WORKOUTS = {
  monday: [],
  tuesday: [],
  wednesday: [],
  thursday: [],
  friday: [],
  saturday: [],
  sunday: [],
  extra: [],
}

const exerciseLibrary = {
  Cardio: [
    'Treadmill Walking',
    'Incline Treadmill Walking',
    'Easy Recovery Walking',
  ],

  Chest: [
    'Dumbbell Bench Press',
    'Incline Dumbbell Press',
    'Push-ups',
  ],

  Back: [
    'Dumbbell Rows',
    'One-Arm Dumbbell Rows',
    'Pull-ups',
    'Dumbbell Pullovers',
  ],

  Shoulders: [
    'Dumbbell Shoulder Press',
    'Dumbbell Lateral Raises',
    'Dumbbell Reverse Flies',
  ],

  Biceps: [
    'Dumbbell Bicep Curls',
    'Hammer Curls',
  ],

  Triceps: [
    'Overhead Triceps Extensions',
    'Push-ups',
    'Bench Press',
    'Incline Press',
  ],

  'Quadriceps / Front of Legs': [
    'Leg Press',
    'Leg Extension',
    'Bulgarian Split Squats',
    'Reverse Lunges',
    'Goblet Squats',
  ],

  'Hamstrings / Glutes': [
    'Seated Leg Curl',
    'Romanian Deadlifts',
    'Bulgarian Split Squats',
    'Reverse Lunges',
  ],

  Hips: [
    'Hip Abductor',
    'Hip Adductor',
  ],

  Calves: [
    'Calf Raise Machine',
    'Standing Dumbbell Calf Raises',
  ],

  'Core / Abs': [
    'Reverse Crunches',
    'Hanging Leg Raises',
    'Flutter Kicks',
    'Weighted Sit-ups',
    'Plank',
    'Side Plank',
    'Dumbbell Suitcase Hold',
  ],

  'Free Weights': [
    'Barbell Bench Press',
    'Dumbbell Floor Press',
    'Dumbbell Chest Fly',
    'Incline Dumbbell Chest Fly',
    'Barbell Bent-Over Row',
    'Chest-Supported Dumbbell Row',
    'Dumbbell Renegade Row',
    'Barbell Deadlift',
    'Dumbbell Romanian Deadlift',
    'Kettlebell Deadlift',
    'Arnold Press',
    'Dumbbell Front Raise',
    'Dumbbell Rear-Delt Fly',
    'Barbell Shrugs',
    'Barbell Bicep Curl',
    'Incline Dumbbell Curl',
    'Concentration Curl',
    'Zottman Curl',
    'Dumbbell Skull Crusher',
    'Dumbbell Triceps Kickback',
    'Close-Grip Barbell Bench Press',
    'Dumbbell Goblet Squat',
    'Barbell Front Squat',
    'Dumbbell Reverse Lunge',
    'Dumbbell Bulgarian Split Squat',
    'Dumbbell Step-Up',
    'Barbell Hip Thrust',
    'Dumbbell Glute Bridge',
    'Kettlebell Swing',
    'Kettlebell Goblet Squat',
    'Dumbbell Farmer Carry',
    'Dumbbell Side Bend',
    'Weighted Plank',
    'Plate Pinch Hold',
  ],

  'Recovery / Mobility': [
    'Easy Walking',
    'Light Stretching',
    'Complete Rest Day',
  ],
}

const workoutMetDatabase = {
  'Dumbbell Bench Press': 5,
  'Incline Dumbbell Press': 5,
  'Push-ups': 3.8,
  'Dumbbell Rows': 5,
  'One-Arm Dumbbell Rows': 5,
  'Pull-ups': 8,
  'Dumbbell Pullovers': 5,
  'Dumbbell Shoulder Press': 5,
  'Dumbbell Lateral Raises': 3.5,
  'Dumbbell Reverse Flies': 3.5,
  'Dumbbell Bicep Curls': 3.5,
  'Hammer Curls': 3.5,
  'Overhead Triceps Extensions': 3.5,
  'Bench Press': 5,
  'Incline Press': 5,
  'Leg Press': 5,
  'Leg Extension': 3.5,
  'Bulgarian Split Squats': 5,
  'Reverse Lunges': 5,
  'Goblet Squats': 5,
  'Seated Leg Curl': 3.5,
  'Romanian Deadlifts': 5,
  'Hip Abductor': 3.5,
  'Hip Adductor': 3.5,
  'Calf Raise Machine': 3.5,
  'Standing Dumbbell Calf Raises': 3.5,
  'Reverse Crunches': 3.8,
  'Hanging Leg Raises': 3.8,
  'Weighted Sit-ups': 3.8,
  'Plank': 3.8,
  'Side Plank': 3.8,
  'Dumbbell Suitcase Hold': 3.5,
  'Flutter Kicks': 3.8,
}

function estimateCalories(exercise, bodyWeight) {
  const weightInPounds = Number(bodyWeight) > 0 ? Number(bodyWeight) : 150
  if (exercise.cardio || exercise.minutes !== undefined) {
    const minutes = Number(exercise.time ?? exercise.minutes)
    const distance = Number(exercise.distance)
    const cardioMinutes = minutes > 0 ? minutes : distance > 0 ? distance * 10 : 0
    if (!Number.isFinite(cardioMinutes) || cardioMinutes <= 0) return 0
    const incline = Math.max(0, Number(exercise.incline) || 0)
    const speed = Math.max(0, Number(exercise.speed) || 0)
    const met = 3.5 + Math.min(incline, 20) * 0.15 + Math.min(speed, 12) * 0.08
    return Math.round(met * 3.5 * (weightInPounds / 2.205) / 200 * cardioMinutes)
  }
  const sets = Number(exercise.sets)
  const reps = Number(exercise.reps)
  if (!Number.isFinite(sets) || !Number.isFinite(reps) || sets <= 0 || reps <= 0) return 0

  const kilograms = weightInPounds / 2.205
  const met = workoutMetDatabase[exercise.name] || 4
  const activeMinutes = sets * (reps * 4 / 60)
  const restMinutes = Math.max(0, sets - 1)
  const totalMinutes = activeMinutes + restMinutes
  return Math.round(met * 3.5 * kilograms / 200 * totalMinutes)
}

function localDate() {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

function currentMonth() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function youtubeSearchUrl(exerciseName) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exerciseName} proper form`)}`
}

function weekStart(dateString) {
  const [year, month, day] = dateString.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const daysFromMonday = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - daysFromMonday)
  return date.toISOString().slice(0, 10)
}

function normalizeRewards(profile, trackRewards) {
  profile = cleanWorkoutProfile(profile)
  const monthlyWorkoutDates = profile.rewardMonth === currentMonth() &&
    Array.isArray(profile.monthlyWorkoutDates)
    ? profile.monthlyWorkoutDates
    : []

  if (!trackRewards) {
    const workoutProfile = { ...profile }
    delete workoutProfile.completedWeeks
    delete workoutProfile.rewardPoints
    return {
      ...workoutProfile,
      rewardMonth: currentMonth(),
      monthlyWorkoutDates,
    }
  }

  if (profile.rewardMonth === currentMonth()) {
    return {
      ...profile,
      monthlyWorkoutDates,
      completedWeeks: Array.isArray(profile.completedWeeks) ? profile.completedWeeks : [],
      rewardPoints: Number.isInteger(profile.rewardPoints) ? profile.rewardPoints : 0,
    }
  }

  return {
    ...profile,
    rewardMonth: currentMonth(),
    monthlyWorkoutDates: [],
    completedWeeks: [],
    rewardPoints: 0,
  }
}

function App({ initialProfile, accountEmail, onSignOut, theme, onToggleTheme }) {
  const isQuestTheme = accountEmail?.trim().toLowerCase() === 'bzarinetchi@gmail.com'
  const dashboardClass = isQuestTheme ? 'dashboard quest-theme pokemon-theme' : 'dashboard'
  const [screen, setScreen] = useState('home')
  const [selectedDay, setSelectedDay] = useState(() =>
    ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()]
  )
  const [selectedCategory, setSelectedCategory] = useState('Cardio')
  const [pastedWorkout, setPastedWorkout] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [profile, setProfile] = useState(() => normalizeRewards(initialProfile, isQuestTheme))
  const [storageError, setStorageError] = useState('')
  const [saving, setSaving] = useState(false)
  const saveQueue = useRef(Promise.resolve())
  const latestProfile = useRef(normalizeRewards(initialProfile, isQuestTheme))
  const revision = useRef(0)
  const weeklyWorkouts = profile.weeklyWorkouts || {
  monday: [],
  tuesday: [],
  wednesday: [],
  thursday: [],
  friday: [],
  saturday: [],
  sunday: [],
  extra: [],
}

const workout = weeklyWorkouts[selectedDay] || []
  const completed = profile.completed || []
  const personalExercises = Object.values(weeklyWorkouts).flat().filter(item => item.prescription)
  const availableLibrary = { ...exerciseLibrary, ...(personalExercises.length ? { 'My imported exercises': [...new Set(personalExercises.map(item => item.name))] } : {}) }

  function updateProfile(changes) {
    const next = cleanWorkoutProfile({ ...latestProfile.current, ...changes })
    latestProfile.current = next
    setProfile(next)
    setSaving(true)
    const currentRevision = ++revision.current
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        const { data, error } = await supabase.from('member_profiles').update({ data: next }).eq('user_id', initialProfile.id).select('user_id').single()
        if (error || !data) throw error || new Error('Save failed')
        if (revision.current === currentRevision) setStorageError('')
      } catch {
        setStorageError('Your latest changes could not be saved to your account. Keep this tab open and retry.')
      } finally {
        if (revision.current === currentRevision) setSaving(false)
      }
    })
  }

  function setWorkout(next) {
    const nextWeeklyWorkouts = {
      ...weeklyWorkouts,
      [selectedDay]: next,
    }

    updateProfile({
      weeklyWorkouts: nextWeeklyWorkouts,
      completed: completed.filter(name => next.some(item => `${item.session || ""}|${item.name}` === name)),
    })
  }

  function setCompleted(next) {
    updateProfile({ completed: next })
  }

  function importWorkoutPlan() {
    const parsedPlan = parseWorkoutPlanText(pastedWorkout, selectedDay)
    const daysWithExercises = Object.entries(parsedPlan).filter(([, exercises]) => exercises.length > 0)

    if (!daysWithExercises.length) {
      setStorageError('Paste a workout with exercises like "Push-ups 3×15" or "Treadmill 30 minutes at 3.8 mph".')
      return
    }

    const nextWeeklyWorkouts = mergeWorkoutPlan(weeklyWorkouts, parsedPlan)

    updateProfile({
      weeklyWorkouts: nextWeeklyWorkouts,
      completed: completed.filter(name => (nextWeeklyWorkouts[selectedDay] || []).some(item => `${item.session || ""}|${item.name}` === name)),
    })

    setPastedWorkout('')
    setScreen('home')
  }

  function saveDetails(details) {
    updateProfile(details)
    setScreen('home')
  }

  function signOut() {
    onSignOut()
  }

  function clearWorkoutData() {
    setMenuOpen(false)
    if (!window.confirm('Wipe all saved workout plans, workout history, and workout progress? Your profile, nutrition, and weight data will be kept. This cannot be undone.')) {
      return
    }

    setScreen('home')
    updateProfile({
      workout: [],
      weeklyWorkouts: { ...EMPTY_WEEKLY_WORKOUTS },
      workoutHistory: [],
      completed: [],
      sessions: 0,
      rewardMonth: currentMonth(),
      monthlyWorkoutDates: [],
      personalPlanLoaded: false,
      ...(isQuestTheme ? { completedWeeks: [], rewardPoints: 0 } : {}),
    })
  }

  function addExercise(name) {
    const alreadyAdded = workout.some(
      (exercise) => exercise.name === name
    )

    if (alreadyAdded) {
      return
    }

    const imported = personalExercises.find(item => item.name === name)
    if (imported) {
      setWorkout([...workout, { ...imported, session: '', dayTitle: '' }])
      return
    }
    const isCardio = name.toLowerCase().includes('treadmill') ||
      name.toLowerCase().includes('walking') ||
      name.toLowerCase().includes('stretching')
    const newExercise = {
      name,
      cardio: isCardio,
      sets: '3',
      reps: '10',
      weight: '',
      time: isCardio ? '' : undefined,
      distance: isCardio ? '' : undefined,
      speed: isCardio ? '' : undefined,
      incline: isCardio ? '' : undefined,
    }

    setWorkout([...workout, newExercise])
  }

  function removeExercise(name, session) {
    setWorkout(
      workout.filter((exercise) => exercise.name !== name || (exercise.session || "") !== (session || ""))
    )
  }

  function updateExercise(name, field, value, session) {
    setWorkout(
      workout.map((exercise) =>
        exercise.name === name && (exercise.session || "") === (session || "")
          ? {
              ...exercise,
              [field]: value,
            }
          : exercise
      )
    )
  }

  function toggleComplete(name) {
    if (completed.includes(name)) {
      setCompleted(
        completed.filter((exercise) => exercise !== name)
      )
    } else {
      setCompleted([...completed, name])
    }
  }

  function finishWorkout() {
  const finishedWorkout = weeklyWorkouts[selectedDay] || []

  const nextWeeklyWorkouts = {
    ...weeklyWorkouts,
    [selectedDay]: finishedWorkout,
  }

  const workoutDate = localDate()
  const monthlyWorkoutDates = Array.from(new Set([
    ...(profile.monthlyWorkoutDates || []),
    workoutDate,
  ]))
  const completedWeeks = isQuestTheme ? profile.completedWeeks || [] : []
  const currentWeek = weekStart(workoutDate)
  const completedWorkoutsThisWeek = isQuestTheme
    ? monthlyWorkoutDates.filter(date => weekStart(date) === currentWeek).length
    : 0
  const earnsPoint = isQuestTheme &&
    completedWorkoutsThisWeek >= 7 &&
    !completedWeeks.includes(currentWeek)

  updateProfile({
    weeklyWorkouts: nextWeeklyWorkouts,
    completed: [],
    sessions: (profile.sessions || 0) + 1,
    rewardMonth: currentMonth(),
    monthlyWorkoutDates,
    ...(isQuestTheme ? {
      completedWeeks: earnsPoint ? [...completedWeeks, currentWeek] : completedWeeks,
      rewardPoints: (profile.rewardPoints || 0) + (earnsPoint ? 1 : 0),
    } : {}),
    workoutHistory: [
      ...(Array.isArray(profile.workoutHistory) ? profile.workoutHistory : []),
      {
        id: `workout-${workoutDate}-${(profile.sessions || 0) + 1}`,
        date: workoutDate,
        day: selectedDay,
        exercises: finishedWorkout.map(({ name, weight }) => ({ name, weight })),
      },
    ],
  })

  setScreen('home')
}

  const progress =
    workout.length === 0
      ? 0
      : Math.round(
          (completed.length / workout.length) * 100
        )

  const rewardPoints = isQuestTheme ? Math.max(0, profile.rewardPoints || 0) : 0
  const rewardProgress = Math.min(rewardPoints / 4, 1)
  const monthlyWorkoutCount = (profile.monthlyWorkoutDates || []).length
  const totalXp = (profile.sessions || 0) * 100
  const trainerLevel = Math.floor(totalXp / 500) + 1
  const levelXp = totalXp % 500
  const currentWeekWorkoutCount = isQuestTheme
    ? (profile.monthlyWorkoutDates || []).filter(date => weekStart(date) === weekStart(localDate())).length
    : 0


  const daySelector = (
    <div className="day-picker bubble-control">
      <label htmlFor="workout-day"><strong>Workout day</strong><span>Select a day.</span></label>
      <select id="workout-day" value={selectedDay} onChange={event => {
        setSelectedDay(event.target.value)
        setCompleted([])
      }}>
        {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'extra'].map(day =>
          <option key={day} value={day}>{day.charAt(0).toUpperCase() + day.slice(1)}</option>
        )}
      </select>
    </div>
  )

  const navigation = (
    <nav className="profile-nav" aria-label="Profile navigation">
      <button className={`nav-action${isQuestTheme && screen === 'home' ? ' is-current' : ''}`} aria-current={screen === 'home' ? 'page' : undefined} onClick={() => setScreen('home')}>Dashboard</button>
      <button className={`nav-action${isQuestTheme && screen === 'nutrition' ? ' is-current' : ''}`} aria-current={screen === 'nutrition' ? 'page' : undefined} onClick={() => setScreen('nutrition')}>Log Food</button>
      <button className={`nav-action${isQuestTheme && screen === 'weight' ? ' is-current' : ''}`} aria-current={screen === 'weight' ? 'page' : undefined} onClick={() => setScreen('weight')}>Progress</button>
      {isQuestTheme && <button className={`nav-action${screen === 'dex' ? ' is-current' : ''}`} aria-current={screen === 'dex' ? 'page' : undefined} onClick={() => setScreen('dex')}>Pokédex</button>}
      <button className={`nav-action${isQuestTheme && screen === 'profile' ? ' is-current' : ''}`} aria-current={screen === 'profile' ? 'page' : undefined} onClick={() => setScreen('profile')}>{isQuestTheme ? 'Trainer Profile' : 'Profile'}</button>
      <div className="settings-menu">
        <button
          className="nav-action settings-button"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="settings-menu-panel"
          onClick={() => setMenuOpen(open => !open)}
        >
          Settings
        </button>
        {menuOpen && (
          <div className="settings-menu-panel" id="settings-menu-panel">
            <button className="settings-menu-item" type="button" onClick={() => { setMenuOpen(false); setScreen('builder') }}>{isQuestTheme ? 'Plan Workout' : 'Log Workout'}</button>
            <button className="settings-menu-item" type="button" onClick={() => { setMenuOpen(false); setScreen('info') }}>Exercise guide</button>
            <button className="settings-menu-item" type="button" onClick={() => { setMenuOpen(false); onToggleTheme() }}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
            <button className="settings-menu-item danger" type="button" disabled={saving} onClick={clearWorkoutData}>Wipe saved workouts</button>
            <a className="settings-menu-item" href="?legal=terms">Terms of Use / EULA</a>
            <a className="settings-menu-item" href="?legal=privacy">Privacy Policy</a>
            <a className="settings-menu-item" href="?legal=disclaimer">Health Disclaimer</a>
            <a className="settings-menu-item" href="?legal=community">Community Rules</a>
            <a className="settings-menu-item" href="?legal=contact">Contact</a>
            <button className="settings-menu-item" type="button" disabled={saving} onClick={signOut}>Sign out</button>
          </div>
        )}
      </div>
    </nav>
  )
  const notice = <>{saving && <p className="welcome" role="status">Saving changes...</p>}{storageError && <div className="storage-error" role="alert">{storageError} <button className="secondary-button" disabled={saving} onClick={() => updateProfile({})}>Retry save</button></div>}</>

  if (screen === 'dex' && isQuestTheme) {
    return (
      <main className={dashboardClass}>
        <header className="top-bar"><Brand />{navigation}</header>
        {notice}
        <Suspense fallback={<p role="status">Loading your Pokédex…</p>}>
          <PokemonDex userId={profile.id} />
        </Suspense>
        <div className="welcome"><button className="secondary-button" onClick={() => setScreen('home')}>Dashboard</button></div>
      </main>
    )
  }

  if (screen === 'nutrition') {
    return <main className={`${dashboardClass} food-screen`}>
      <header className="top-bar"><Brand />{navigation}</header>
      {notice}
      <section className="food-page-heading"><p>DAILY TRACKER</p><h2>Food &amp; calories</h2></section>
      <Nutrition key={profile.id} profile={profile} onSave={updateProfile} />
      <div className="welcome"><button className="secondary-button" onClick={() => setScreen('home')}>Dashboard</button></div>
    </main>
  }

  if (screen === 'weight') {
    return <main className={dashboardClass}>
      <header className="top-bar"><Brand />{navigation}</header>
      {notice}
      <section className="welcome"><p>Progress</p><h2>Weight</h2></section>
      <WeightTracker key={profile.id} profile={profile} onSave={updateProfile} />
      <div className="welcome"><button className="secondary-button" onClick={() => setScreen('home')}>Dashboard</button></div>
    </main>
  }

  if (screen === 'info') {
    return <main className={dashboardClass}>
      <header className="top-bar"><Brand />{navigation}</header>
      {notice}
      <section className="welcome"><p>Workout Info</p><h2>Exercise guide</h2></section>
      <section className="workout-card info-card">
        <h3>Exercise videos</h3>
        <div className="info-list">
          {Object.entries(availableLibrary).map(([category, exercises]) => (
            <div className="info-group" key={category}>
              <h4>{category}</h4>
              {exercises.map(exercise => (
                <a className="video-link" href={youtubeSearchUrl(exercise)} target="_blank" rel="noreferrer" key={exercise}>
                  <span>{exercise}</span>
                  <span aria-hidden="true">Watch search ↗</span>
                </a>
              ))}
            </div>
          ))}
        </div>
      </section>
      <div className="welcome"><button className="secondary-button" onClick={() => setScreen('home')}>Dashboard</button></div>
    </main>
  }

  if (screen === 'home' || screen === 'profile') {
    return (
      <main className={dashboardClass}>
        <header className="top-bar">
          <Brand />
          {navigation}
        </header>
        {notice}
        <section className="welcome"><p>{isQuestTheme ? 'POKÉMON TRAINER' : "You're With Us Fitness"}</p><h2>{isQuestTheme ? screen === 'profile' ? 'Trainer Profile' : 'Trainer Dashboard' : 'Dashboard'}</h2></section>
        {screen === 'profile' ? (
          <section className="workout-card settings-card">
            <h3>{isQuestTheme ? 'Trainer details' : 'Edit profile'}</h3>
            <ProfileForm profile={profile} onSave={saveDetails} onCancel={() => setScreen('home')} />
          </section>
        ) : (
          <>
            {isQuestTheme && (
              <section className="quest-profile" aria-labelledby="quest-profile-title">
                <div className="quest-profile-heading">
                  <div>
                    <p className="quest-eyebrow">POKÉMON TRAINER</p>
                    <h3 id="quest-profile-title">{profile.name || 'Adventurer'}</h3>
                  </div>
                  <span className="quest-level">LEVEL {trainerLevel}</span>
                </div>
                <div className="quest-xp-labels"><span>{totalXp} XP</span><span>{levelXp} / 500 XP to next level</span></div>
                <div className="quest-xp-track" role="progressbar" aria-label="Experience to next level" aria-valuenow={levelXp} aria-valuemin={0} aria-valuemax={500}>
                  <div className="quest-xp-fill" style={{ width: `${levelXp / 5}%` }} />
                </div>
                <div className="quest-badges" aria-label="Achievement badges">
                  <span className={`quest-badge${profile.sessions > 0 ? ' earned' : ''}`} aria-label={profile.sessions > 0 ? 'Earned: First Workout' : 'Not earned: First Workout'}><span aria-hidden="true">★</span> First Workout</span>
                  <span className={`quest-badge${currentWeekWorkoutCount >= 3 ? ' earned' : ''}`} aria-label={currentWeekWorkoutCount >= 3 ? 'Earned: 3 workouts this week' : 'Goal: 3 workouts this week'}><span aria-hidden="true">◆</span> 3 this week</span>
                  <span className={`quest-badge${(profile.completedWeeks || []).length > 0 ? ' earned' : ''}`} aria-label={(profile.completedWeeks || []).length > 0 ? 'Earned: Full Workout Week' : 'Goal: Full Workout Week'}><span aria-hidden="true">✦</span> Full Week</span>
                </div>
              </section>
            )}
            {daySelector}
            <div className="stats-grid">
              <section className="stat-card"><p>Workouts this month</p><h3>{monthlyWorkoutCount}</h3></section>
              <section className="stat-card"><p>Exercises scheduled</p><h3>{workout.length}</h3></section>
            </div>
            <p className="small-text selected-day-label">{isQuestTheme ? `${selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)} workout plan` : selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)}</p>
            <section className="workout-card">
              {workout[0]?.dayTitle && <h3>{workout[0].dayTitle}</h3>}
              {isQuestTheme && workout.length === 0 && selectedDay !== 'sunday' && <h3>No workout planned for this day</h3>}
              {selectedDay === 'sunday' && workout.length === 0 && <p>Rest day — optional relaxed walk. No required workout.</p>}
              {workout.map((item, index) => <div key={index}>
                {item.session && item.session !== workout[index - 1]?.session && <h4>{item.session}</h4>}
                <p><strong>{item.name}</strong>{item.prescription && ' — ' + item.prescription}</p>
                {item.notes && <p style={{ whiteSpace: 'pre-line' }}>{item.notes}</p>}
              </div>)}
              <button className="main-button" onClick={() => setScreen(workout.length > 0 ? 'workout' : 'builder')}>{workout.length > 0 ? 'Continue workout' : isQuestTheme ? 'Choose a workout' : 'Log Workout'}</button>
            </section>
            {isQuestTheme && (
              <section className="reward-card">
                <div className="reward-copy">
                  <p className="small-text">Trainer rewards</p>
                  <h3>{rewardPoints >= 4 ? 'Prize unlocked' : `${rewardPoints} of 4 points`}</h3>
                  <p className="reward-week">This week: {currentWeekWorkoutCount} / 7 workouts</p>
                </div>
                <div className="reward-pie" style={{ '--reward-progress': `${rewardProgress * 360}deg` }} role="img" aria-label={`${rewardPoints} of 4 reward points earned this month`}>
                  <strong>{Math.min(rewardPoints, 4)}</strong>
                  <span>/ 4</span>
                </div>
              </section>
            )}
            {isQuestTheme && (
              <section className="pokemon-field-card" aria-labelledby="pokemon-field-title">
                <div className="pokemon-field-copy">
                  <img className="pokemon-wordmark" src="/pokemon-dex/pokemon-wordmark.png" alt="Pokémon" />
                  <p className="pokemon-field-eyebrow">TRAINER DASHBOARD</p>
                  <h3 id="pokemon-field-title">One step at a time.</h3>
                  <p>Choose today’s workout. Complete activities in the app to earn Pokémon for your Pokédex.</p>
                  <button className="secondary-button" type="button" onClick={() => setScreen('dex')}>View Pokédex</button>
                </div>
                <div className="pokemon-field-art">
                  <img className="pokemon-meadow" src="/pokemon-dex/mareep-meadow.png" alt="A sunny meadow filled with Mareep, with Ampharos standing in the distance." />
                  <img className="pokemon-field-ball" src="/pokemon-dex/pokeball.webp" alt="" />
                </div>
              </section>
            )}
          </>
        )}
      </main>
    )
  }

  if (screen === 'builder') {
    return (
      <div className={dashboardClass}>

        <header className="top-bar">

          <Brand />

          {navigation}

        </header>

        {notice}
        <section className="welcome">

          <p>Workout Builder</p>

          <h2>
            {isQuestTheme ? `Plan ${selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)} Workout` : `Build ${selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)} Workout`}
          </h2>

        </section>

        {daySelector}

        <section className="workout-card">
          <p className="small-text">Paste a workout plan</p>
          <h3>Paste a plan</h3>
          <textarea
            className="paste-workout"
            value={pastedWorkout}
            onChange={event => setPastedWorkout(event.target.value)}
            placeholder={'Example:\nMonday — Push + intervals\nDumbbell bench press 4×8 at 35 lb each\nTreadmill 30 minutes at 3.8 mph, incline 8'}
          />
          <button className="main-button" type="button" onClick={importWorkoutPlan}>Add pasted workout</button>
        </section>

        <section className="goal-card">

          <p className="small-text">
            Exercise Library
          </p>

          <h3>
            Choose a Category
          </h3>

          <div className="bubble-control category-picker">
            <label htmlFor="exercise-category">Exercise group</label>
            <select id="exercise-category" value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}>
              {Object.keys(availableLibrary).map(category => <option key={category}>{category}</option>)}
            </select>
          </div>

        </section>

        <section className="workout-card">

          <p className="small-text">
            {selectedCategory}
          </p>

          <h3>
            Available Exercises
          </h3>

          {(availableLibrary[selectedCategory] || []).map(
            (exercise) => (
              <div
                className="exercise"
                key={exercise}
              >

                <span>
                  {exercise}
                </span>

                <a className="exercise-video-link" href={youtubeSearchUrl(exercise)} target="_blank" rel="noreferrer">YouTube</a>

                <button
                  onClick={() =>
                    addExercise(exercise)
                  }
                >
                  Add
                </button>

              </div>
            )
          )}

        </section>

        <section className="workout-card">

          <p className="small-text">
            {selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)} Workout
          </p>

          <h3>
            Selected Exercises
          </h3>

          {workout.length === 0 && (
            <p className="empty-message">
              No exercises added yet.
            </p>
          )}

          {workout.map((exercise) => (

            <div
              className="builder-exercise"
              key={`${exercise.session || ""}-${exercise.name}`}
            >

              <div className="builder-title">

                <strong>
                  {exercise.name}
                </strong>

                <button
                  onClick={() =>
                    removeExercise(
                      exercise.name, exercise.session
                    )
                  }
                >
                  Remove
                </button>

              </div>

              {exercise.session && <h4>{exercise.session}</h4>}
              {exercise.notes && <p style={{ whiteSpace: 'pre-line' }}>{exercise.notes}</p>}
              {exercise.prescription ? (
                <label>Workout instructions
                  <input value={exercise.prescription} onChange={event => updateExercise(exercise.name, 'prescription', event.target.value, exercise.session)} />
                </label>
              ) : exercise.cardio || exercise.minutes !== undefined ? (
                <div className="exercise-inputs cardio-inputs">
                  <label>
                    Time (min)
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={exercise.time ?? exercise.minutes ?? ''}
                      onChange={(event) => updateExercise(exercise.name, 'time', event.target.value)}
                    />
                  </label>
                  <label>
                    Speed (mph)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={exercise.speed || ''}
                      onChange={(event) => updateExercise(exercise.name, 'speed', event.target.value)}
                    />
                  </label>
                  <label>
                    Distance (mi)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={exercise.distance || ''}
                      onChange={(event) => updateExercise(exercise.name, 'distance', event.target.value)}
                    />
                  </label>
                  <label>
                    Incline (%)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={exercise.incline || ''}
                      onChange={(event) => updateExercise(exercise.name, 'incline', event.target.value)}
                    />
                  </label>
                </div>
              ) : (
                <div className="exercise-inputs">

                <label>
                  Sets

                  <input
                    type="number"
                    min="1"
                    value={exercise.sets || ''}
                    onChange={(event) =>
                      updateExercise(
                        exercise.name,
                        'sets',
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  Reps

                  <input
                    type="number"
                    min="1"
                    value={exercise.reps || ''}
                    onChange={(event) =>
                      updateExercise(
                        exercise.name,
                        'reps',
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  Weight (lb)

                  <input
                    type="number"
                    min="0"
                    placeholder="bodyweight"
                    value={exercise.weight || ''}
                    onChange={(event) =>
                      updateExercise(
                        exercise.name,
                        'weight',
                        event.target.value
                      )
                    }
                  />
                </label>
                </div>
              )}

              <p className="calorie-estimate">
                {exercise.prescription ? 'Included in the daily plan estimate; no individual calorie calculation' : `Estimated calories: ${estimateCalories(exercise, profile.bodyWeight)}`}
              </p>

            </div>
          ))}

          {workout.length > 0 && (

            <button
              className="main-button"
              onClick={() =>
                setScreen('workout')
              }
            >
              Continue Workout
            </button>

          )}

        </section>

      </div>
    )
  }

  if (screen === 'workout') {
    return (
      <div className={dashboardClass}>

        <header className="top-bar">

          <Brand />

          {navigation}
        </header>
        {notice}

        <section className="welcome">

          <p>{selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)}</p>

          <h2>
          Workout
          </h2>

        </section>

        {daySelector}

        <section className="goal-card">

          <div className="goal-header">

            <div>
              <p className="small-text">
                Workout Progress
              </p>

              <h3>
                {progress}% Complete
              </h3>
            </div>

            <strong>
              {completed.length} / {workout.length}
            </strong>

          </div>

          <div className="progress-track">

            <div
              className="progress-fill"
              style={{
                width: `${progress}%`,
              }}
            />

          </div>

        </section>

        <section className="workout-card">

          {workout.map((exercise) => {

            const isDone =
              completed.includes(
                `${exercise.session || ""}|${exercise.name}`
              )

            return (
              <div
                className="active-workout-card"
                key={`${exercise.session || ""}-${exercise.name}`}
              >

                <h3>
                  {exercise.name}
                </h3>

                <a className="exercise-video-link" href={youtubeSearchUrl(exercise.name)} target="_blank" rel="noreferrer">Find a video on YouTube ↗</a>

                {exercise.session && <h4>{exercise.session}</h4>}
                {exercise.notes && <p style={{ whiteSpace: 'pre-line' }}>{exercise.notes}</p>}
                {exercise.prescription ? <p>{exercise.prescription}</p> : exercise.cardio || exercise.minutes !== undefined ? (
                  <p>
                    {exercise.time || exercise.minutes ? `${exercise.time || exercise.minutes} minutes` : 'Time not set'}
                    {exercise.speed && ` · ${exercise.speed} mph`}
                    {exercise.incline && ` · Incline ${exercise.incline}%`}
                    {exercise.distance && ` · ${exercise.distance} mi`}
                  </p>
                ) : (
                  <p>
                    {exercise.sets || 0} sets × {exercise.reps || 0} reps
                    {exercise.weight && ` · ${exercise.weight} lbs`}
                  </p>
                )}

                <p className="calorie-estimate">
                  {exercise.prescription ? 'Included in the daily plan estimate; no individual calorie calculation' : `Estimated calories: ${estimateCalories(exercise, profile.bodyWeight)}`}
                </p>

                <button
                  className={
                    isDone
                      ? 'complete-button completed-button'
                      : 'complete-button'
                  }
                  onClick={() =>
                    toggleComplete(
                      `${exercise.session || ""}|${exercise.name}`
                    )
                  }
                >
                  {isDone
                    ? 'Completed ✓'
                    : 'Complete Exercise'}
                </button>

              </div>
            )
          })}

          {completed.length === workout.length &&
            workout.length > 0 && (

              <button
                className="main-button"
                onClick={finishWorkout}
              >
                Finish Workout
              </button>

            )}

        </section>

      </div>
    )
  }

  return null
}

export default App
