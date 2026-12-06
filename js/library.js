// Workout library templates. Paces are filled from the runner's own training paces at display time.
// paceKey: which training pace the main set uses. km: total distance including warm-up/cool-down.
export const LIBRARY = [
  // Easy
  { id: 'easy-30', type: 'easy', name: '30-minute easy run', km: 5, min: 30, level: 1, goal: 'endurance', paceKey: 'easy', warmup: '5 min brisk walk or very gentle jog.', main: '30 min at a relaxed, conversational pace. Nose-breathing is a good check.', cooldown: '5 min walk and calf/hamstring stretches.' },
  { id: 'easy-strides', type: 'easy', name: 'Easy run + strides', km: 7, min: 42, level: 1, goal: 'speed', paceKey: 'easy', warmup: '5 min gentle jog.', main: '6 km easy, then 6 × 20 s strides — smooth, fast, relaxed — with 60 s walk between.', cooldown: '5 min easy jog.' },
  { id: 'run-walk', type: 'easy', name: 'Run/walk builder', km: 3, min: 30, level: 1, goal: 'endurance', paceKey: 'easy', warmup: '5 min brisk walk.', main: '8 × (2 min easy run / 1 min walk).', cooldown: '5 min walk.' },
  { id: 'easy-60', type: 'easy', name: '60-minute aerobic run', km: 10, min: 60, level: 2, goal: 'endurance', paceKey: 'easy', warmup: 'Start the first 10 min slower than easy pace.', main: '60 min steady aerobic running in Zone 2.', cooldown: '5 min walk, hip and calf mobility.' },
  // Recovery
  { id: 'rec-20', type: 'recovery', name: '20-minute shake-out', km: 3, min: 20, level: 1, goal: 'recovery', paceKey: 'recovery', warmup: '3 min walk.', main: '20 min very easy — slower than you think.', cooldown: '5 min walk and gentle stretching.' },
  { id: 'rec-40', type: 'recovery', name: 'Recovery run', km: 6, min: 40, level: 2, goal: 'recovery', paceKey: 'recovery', warmup: '3 min walk.', main: '35 min in Zone 1 on soft surfaces if possible.', cooldown: '5 min walk and foam rolling.' },
  // Tempo
  { id: 'tempo-20', type: 'tempo', name: 'Classic 20-minute tempo', km: 8, min: 45, level: 2, goal: 'speed', paceKey: 'threshold', warmup: '2 km easy + 4 strides.', main: '20 min continuous at tempo — comfortably hard.', cooldown: '1.5 km easy jog.' },
  { id: 'tempo-cruise', type: 'tempo', name: 'Cruise intervals 3 × 10 min', km: 11, min: 60, level: 3, goal: 'speed', paceKey: 'threshold', warmup: '2 km easy + drills.', main: '3 × 10 min at threshold, 2 min easy jog between.', cooldown: '2 km easy.' },
  { id: 'tempo-prog', type: 'tempo', name: 'Progression run', km: 10, min: 55, level: 2, goal: 'endurance', paceKey: 'threshold', warmup: 'First 3 km at easy pace.', main: 'Next 4 km at steady marathon effort, final 3 km at tempo pace.', cooldown: '5 min walk.' },
  { id: 'tempo-40', type: 'tempo', name: '2 × 20 min threshold', km: 14, min: 75, level: 4, goal: 'race', paceKey: 'threshold', warmup: '3 km easy + strides.', main: '2 × 20 min at threshold with 3 min jog recovery.', cooldown: '2 km easy.' },
  // Intervals
  { id: 'int-400', type: 'intervals', name: '8 × 400 m', km: 7, min: 40, level: 2, goal: 'speed', paceKey: 'interval', warmup: '2 km easy + 4 strides.', main: '8 × 400 m at 5K effort, 90 s jog recovery.', cooldown: '1.5 km easy.' },
  { id: 'int-800', type: 'intervals', name: '6 × 800 m', km: 9, min: 50, level: 3, goal: 'speed', paceKey: 'interval', warmup: '2 km easy, drills, 4 strides.', main: '6 × 800 m at interval pace, 2 min jog recovery.', cooldown: '1.5 km easy.' },
  { id: 'int-1k', type: 'intervals', name: '5 × 1 km', km: 10, min: 55, level: 3, goal: 'race', paceKey: 'interval', warmup: '2 km easy + strides.', main: '5 × 1000 m at 3–5K pace, 2 min 30 s jog recovery.', cooldown: '2 km easy.' },
  { id: 'int-pyramid', type: 'intervals', name: 'Pyramid 400-800-1200-800-400', km: 9, min: 50, level: 3, goal: 'speed', paceKey: 'interval', warmup: '2 km easy + drills.', main: '400 / 800 / 1200 / 800 / 400 m at interval pace, recovery jog = half the rep distance.', cooldown: '1.5 km easy.' },
  { id: 'int-mile', type: 'intervals', name: '4 × 1 mile', km: 12, min: 65, level: 4, goal: 'race', paceKey: 'threshold', warmup: '3 km easy + strides.', main: '4 × 1600 m at 10K–half pace, 2 min jog recovery.', cooldown: '2 km easy.' },
  { id: 'int-fartlek', type: 'fartlek', name: 'Minute-on, minute-off fartlek', km: 7, min: 40, level: 2, goal: 'speed', paceKey: null, warmup: '2 km easy.', main: '10 × 1 min brisk (7/10) / 1 min easy, continuously.', cooldown: '1.5 km easy.' },
  // Long
  { id: 'long-14', type: 'long', name: 'Steady long run 14 km', km: 14, min: 85, level: 2, goal: 'endurance', paceKey: 'long', warmup: 'Ease in over the first 2 km.', main: '14 km in Zone 2. Practise drinking on the move.', cooldown: 'Walk 5 min, refuel within an hour.' },
  { id: 'long-20', type: 'long', name: 'Long run 20 km', km: 20, min: 120, level: 3, goal: 'endurance', paceKey: 'long', warmup: 'Ease in over the first 2 km.', main: '20 km easy, taking 30–60 g carbs per hour after 45 min.', cooldown: 'Walk 5 min, refuel with carbs and protein.' },
  { id: 'long-mp', type: 'long', name: 'Long run with race-pace finish', km: 24, min: 140, level: 4, goal: 'race', paceKey: 'marathon', warmup: 'First 3 km slower than easy pace.', main: '16 km easy, then 8 km at marathon goal pace. Practise race fuelling.', cooldown: 'Walk 10 min, refuel.' },
  { id: 'long-30', type: 'long', name: 'Marathon peak long run 30 km', km: 30, min: 180, level: 5, goal: 'race', paceKey: 'long', warmup: 'Very easy first 3 km.', main: '30 km at easy effort with a gel every 40 min. Rehearse race kit and breakfast.', cooldown: 'Walk, refuel, legs up.' },
  // Hills
  { id: 'hill-short', type: 'hills', name: 'Short hill sprints', km: 6, min: 35, level: 2, goal: 'strength', paceKey: null, warmup: '2 km easy to a steep hill.', main: '8 × 20 s hard uphill sprints, walk back down for full recovery.', cooldown: '2 km easy.' },
  { id: 'hill-long', type: 'hills', name: 'Long hill repeats', km: 9, min: 50, level: 3, goal: 'strength', paceKey: null, warmup: '2 km easy.', main: '6 × 90 s uphill at 10K effort, jog down recovery.', cooldown: '2 km easy.' },
  { id: 'hill-kenyan', type: 'hills', name: 'Kenyan hills', km: 10, min: 55, level: 4, goal: 'strength', paceKey: null, warmup: '2.5 km easy.', main: '20 min continuous up-and-down on a rolling loop: push the climbs, float the descents.', cooldown: '2 km easy.' },
  // Treadmill
  { id: 'tm-incline', type: 'hills', name: 'Treadmill incline ladder', km: 6, min: 40, level: 2, goal: 'strength', paceKey: 'easy', treadmill: true, warmup: '8 min easy at 1%.', main: '2 min each at 2%, 4%, 6%, 8%, 6%, 4%, 2% at easy speed.', cooldown: '5 min walk at 0%.' },
  { id: 'tm-tempo', type: 'tempo', name: 'Treadmill tempo blocks', km: 8, min: 45, level: 2, goal: 'speed', paceKey: 'threshold', treadmill: true, warmup: '10 min easy at 1%.', main: '4 × 5 min at tempo speed, 1 min easy jog between.', cooldown: '5 min easy.' },
  { id: 'tm-int', type: 'intervals', name: 'Treadmill speed 10 × 1 min', km: 7, min: 40, level: 3, goal: 'speed', paceKey: 'interval', treadmill: true, warmup: '10 min easy at 1%.', main: '10 × 1 min fast / 1 min walk or jog.', cooldown: '6 min easy.' },
  // Race pace
  { id: 'rp-5k', type: 'racepace', name: 'Race-pace rehearsal', km: 9, min: 50, level: 3, goal: 'race', paceKey: 'half', warmup: '2 km easy + strides.', main: '3 × 2 km at goal race pace, 90 s jog recovery.', cooldown: '1 km easy.' },
  // Strength
  { id: 'str-core', type: 'strength', name: 'Runner’s core 20', km: 0, min: 20, level: 1, goal: 'strength', paceKey: null, warmup: '3 min mobility.', main: '3 rounds: 40 s plank · 30 s side plank each side · 12 dead bugs · 12 bird dogs · 15 glute bridges.', cooldown: 'Child’s pose and hip-flexor stretch.' },
  { id: 'str-legs', type: 'strength', name: 'Leg strength 35', km: 0, min: 35, level: 2, goal: 'strength', paceKey: null, warmup: '5 min mobility and glute activation.', main: '3 rounds: 12 goblet squats · 10 reverse lunges each leg · 10 single-leg RDLs · 15 single-leg calf raises · 10 step-ups each leg.', cooldown: '5 min stretching.' },
  { id: 'str-plyo', type: 'strength', name: 'Plyometrics & power', km: 0, min: 25, level: 3, goal: 'speed', paceKey: null, warmup: '5 min skipping and drills.', main: '3 rounds: 10 squat jumps · 20 pogo hops · 8 bounding strides each leg · 10 lateral hops each side.', cooldown: 'Calf and quad stretches.' },
  { id: 'str-mob', type: 'strength', name: 'Mobility & injury prevention', km: 0, min: 20, level: 1, goal: 'recovery', paceKey: null, warmup: 'Gentle walk around.', main: 'Hip circles, 90/90 switches, ankle rocks, Copenhagen plank (short lever) 3 × 20 s, eccentric calf drops 3 × 15.', cooldown: 'Foam roll calves, quads and glutes.' },
];

export const GOALS = { endurance: 'Endurance', speed: 'Speed', race: 'Race prep', strength: 'Strength', recovery: 'Recovery' };
export const LEVELS = ['Beginner', 'Easy', 'Moderate', 'Hard', 'Advanced'];
