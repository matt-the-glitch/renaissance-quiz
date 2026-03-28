// === State ===
const state = {
  allArtworks: [],
  artists: [],
  filteredPool: [],
  questions: [],
  currentIndex: 0,
  score: 0,
  answers: [],
};

// === Utilities ===

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(`screen-${name}`).classList.add('active');
}

// === Init ===

async function init() {
  try {
    const res = await fetch('data/artworks.json');
    const data = await res.json();
    state.allArtworks = data.artworks;
    state.artists = data.artists;
    updatePoolInfo();
    showScreen('start');
  } catch (err) {
    console.error('Failed to load artwork data:', err);
  }
}

// === Filters ===

function getFilteredPool() {
  const school = document.getElementById('filter-school').value;
  const era = document.getElementById('filter-era').value;
  const medium = document.getElementById('filter-medium').value;
  return state.allArtworks.filter(a => {
    if (school !== 'all' && a.school !== school) return false;
    if (era !== 'all' && a.era !== era) return false;
    if (medium !== 'all' && a.medium !== medium) return false;
    return true;
  });
}

function getFilteredArtistNames(pool) {
  return [...new Set(pool.map(a => a.artist))];
}

function updatePoolInfo() {
  const pool = getFilteredPool();
  const artists = getFilteredArtistNames(pool);
  const info = document.getElementById('pool-info');
  info.textContent = `${pool.length} artworks from ${artists.length} artists`;
}

// === Question Generation ===
// Balance artists: pick a random artist first, then a random work.
// This prevents Rubens/Cranach from dominating.

function buildBalancedQuestions(pool, count) {
  const byArtist = {};
  pool.forEach(a => {
    if (!byArtist[a.artist]) byArtist[a.artist] = [];
    byArtist[a.artist].push(a);
  });

  const artistNames = Object.keys(byArtist);
  const questions = [];
  const used = new Set();

  for (let i = 0; i < count; i++) {
    // Pick random artist
    const shuffledArtists = shuffle([...artistNames]);
    let picked = null;

    for (const name of shuffledArtists) {
      const available = byArtist[name].filter(a => !used.has(a.id));
      if (available.length > 0) {
        picked = available[Math.floor(Math.random() * available.length)];
        break;
      }
    }

    if (!picked) break; // All artworks used
    used.add(picked.id);
    questions.push(picked);
  }

  return shuffle(questions);
}

function generateChoices(artwork, pool) {
  const correctArtist = artwork.artist;
  const allNames = getFilteredArtistNames(pool);

  // Prefer artists from same school for harder choices
  const sameSchool = allNames.filter(
    n => n !== correctArtist &&
    pool.some(a => a.artist === n && a.school === artwork.school)
  );
  const otherSchool = allNames.filter(
    n => n !== correctArtist && !sameSchool.includes(n)
  );

  let wrong = [];
  const shuffledSame = shuffle([...sameSchool]);
  const shuffledOther = shuffle([...otherSchool]);

  // 2 from same school + 1 other if possible
  wrong.push(...shuffledSame.slice(0, 2));
  wrong.push(...shuffledOther.slice(0, 1));

  // Fill up to 3 if needed
  const remaining = allNames.filter(n => n !== correctArtist && !wrong.includes(n));
  shuffle(remaining);
  while (wrong.length < 3 && remaining.length > 0) {
    wrong.push(remaining.pop());
  }

  wrong = wrong.slice(0, 3);
  return shuffle([correctArtist, ...wrong]);
}

// === Quiz Flow ===

function startQuiz() {
  const pool = getFilteredPool();
  const artistNames = getFilteredArtistNames(pool);

  if (artistNames.length < 4) {
    alert('Need at least 4 artists for choices. Please broaden your filter.');
    return;
  }

  if (pool.length < 5) {
    alert('Not enough artworks. Please broaden your filter.');
    return;
  }

  const count = parseInt(document.getElementById('filter-count').value, 10);
  state.filteredPool = pool;
  state.questions = buildBalancedQuestions(pool, count);
  state.currentIndex = 0;
  state.score = 0;
  state.answers = [];

  showScreen('quiz');
  showQuestion();
}

function showQuestion() {
  const artwork = state.questions[state.currentIndex];
  const choices = generateChoices(artwork, state.filteredPool);

  // Progress
  document.getElementById('quiz-progress').textContent =
    `${state.currentIndex + 1} / ${state.questions.length}`;
  document.getElementById('quiz-score').textContent =
    `${state.score} correct`;

  // Image
  const img = document.getElementById('artwork-image');
  const loader = document.getElementById('artwork-loader');
  img.classList.add('loading');
  loader.classList.remove('hidden');
  loader.textContent = 'Loading...';

  img.onload = () => {
    img.classList.remove('loading');
    loader.classList.add('hidden');
  };
  img.onerror = () => {
    loader.textContent = 'Image unavailable';
    img.classList.add('loading');
  };
  img.src = artwork.image;

  // Preload next image
  if (state.currentIndex + 1 < state.questions.length) {
    const next = new Image();
    next.src = state.questions[state.currentIndex + 1].image;
  }

  // Choices
  const container = document.getElementById('choices');
  container.innerHTML = '';
  choices.forEach((name, i) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.textContent = name;
    btn.addEventListener('click', () => handleAnswer(name, artwork));
    container.appendChild(btn);
  });

  // Hide feedback
  document.getElementById('feedback').classList.add('hidden');
}

function handleAnswer(chosen, artwork) {
  const correct = chosen === artwork.artist;
  if (correct) state.score++;
  state.answers.push({ artwork, correct, chosen });

  // Update score display immediately
  document.getElementById('quiz-score').textContent =
    `${state.score} correct`;

  // Visual feedback on buttons
  document.querySelectorAll('.choice-btn').forEach(btn => {
    btn.disabled = true;
    if (btn.textContent === artwork.artist) {
      btn.classList.add('correct');
    } else if (btn.textContent === chosen && !correct) {
      btn.classList.add('wrong');
    }
  });

  // Feedback panel
  const feedback = document.getElementById('feedback');
  document.getElementById('feedback-text').textContent =
    correct ? 'Correct!' : `No — ${artwork.artist}`;
  document.getElementById('feedback-detail').textContent =
    `${artwork.title}${artwork.year ? ` (${artwork.year})` : ''}`;
  feedback.classList.remove('hidden');
}

function nextQuestion() {
  state.currentIndex++;
  if (state.currentIndex >= state.questions.length) {
    showResults();
  } else {
    showQuestion();
  }
}

// === Results ===

function showResults() {
  showScreen('result');

  const pct = Math.round((state.score / state.questions.length) * 100);
  document.getElementById('result-title').textContent = getResultTitle(pct);
  document.getElementById('result-score').textContent =
    `${state.score} of ${state.questions.length} correct (${pct}%)`;

  // Per-artist breakdown
  const byArtist = {};
  state.answers.forEach(a => {
    const name = a.artwork.artist;
    if (!byArtist[name]) byArtist[name] = { correct: 0, total: 0 };
    byArtist[name].total++;
    if (a.correct) byArtist[name].correct++;
  });

  const breakdown = document.getElementById('result-breakdown');
  breakdown.innerHTML = '';
  Object.entries(byArtist)
    .sort((a, b) => (a[1].correct / a[1].total) - (b[1].correct / b[1].total))
    .forEach(([name, stats]) => {
      const row = document.createElement('div');
      row.className = 'result-row';
      row.innerHTML =
        `<span class="artist-name">${name}</span>` +
        `<span class="artist-score">${stats.correct}/${stats.total}</span>`;
      breakdown.appendChild(row);
    });
}

function getResultTitle(pct) {
  if (pct >= 90) return 'Master Connoisseur';
  if (pct >= 70) return 'Gallery Curator';
  if (pct >= 50) return 'Art Student';
  if (pct >= 30) return 'Museum Visitor';
  return 'Novice Observer';
}

// === Keyboard Support ===

document.addEventListener('keydown', (e) => {
  // 1-4 for choices
  if (e.key >= '1' && e.key <= '4') {
    const btns = document.querySelectorAll('.choice-btn:not(:disabled)');
    const idx = parseInt(e.key, 10) - 1;
    if (btns[idx]) btns[idx].click();
  }
  // Enter for next
  if (e.key === 'Enter') {
    const nextBtn = document.getElementById('btn-next');
    if (nextBtn && !document.getElementById('feedback').classList.contains('hidden')) {
      nextQuestion();
    }
    const startBtn = document.getElementById('btn-start');
    if (document.getElementById('screen-start').classList.contains('active')) {
      startQuiz();
    }
  }
});

// === Event Listeners ===

document.getElementById('btn-start').addEventListener('click', startQuiz);
document.getElementById('btn-next').addEventListener('click', nextQuestion);
document.getElementById('btn-restart').addEventListener('click', () => {
  showScreen('start');
  updatePoolInfo();
});

document.getElementById('filter-school').addEventListener('change', updatePoolInfo);
document.getElementById('filter-era').addEventListener('change', updatePoolInfo);
document.getElementById('filter-medium').addEventListener('change', updatePoolInfo);

// === Go ===

document.addEventListener('DOMContentLoaded', init);
