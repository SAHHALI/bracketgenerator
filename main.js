// Local State Management
let appState = {
    isLoggedIn: false,
    tournaments: [],
    participants: [],
    matches: [],
    currentIdCounter: {
        tournaments: 1,
        participants: 1,
        matches: 1
    }
};

// Load state from sessionStorage
function loadState() {
    const saved = sessionStorage.getItem('bracketAppState');
    if (saved) {
        appState = JSON.parse(saved);
    }
}

// Save state to sessionStorage
function saveState() {
    sessionStorage.setItem('bracketAppState', JSON.stringify(appState));
}

// --- Init ---
document.addEventListener('DOMContentLoaded', () => {
    loadState();
    checkAuth();

    document.getElementById('login-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const u = document.getElementById('username').value;
        const p = document.getElementById('password').value;
        
        if (u === 'admin' && p === 'admin123') {
            appState.isLoggedIn = true;
            saveState();
            checkAuth();
            document.getElementById('login-error').style.display = 'none';
            document.getElementById('login-form').reset();
        } else {
            const err = document.getElementById('login-error');
            err.textContent = 'Invalid credentials. Use admin / admin123';
            err.style.display = 'block';
        }
    });

    document.getElementById('create-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('t-name').value;
        const sport = document.getElementById('t-sport').value;
        const format = document.getElementById('t-format').value;
        const parts = document.getElementById('t-participants').value.split(',').map(s => s.trim()).filter(s => s);

        if (parts.length < 2) {
            alert('Need at least 2 participants');
            return;
        }

        createTournament(name, sport, format, parts);
    });
});

// --- Auth ---
function checkAuth() {
    if (appState.isLoggedIn) {
        showSection('dashboard-section');
        document.getElementById('nav-buttons').style.display = 'flex';
        loadTournaments();
    } else {
        showSection('login-section');
        document.getElementById('nav-buttons').style.display = 'none';
    }
}

function logout() {
    appState.isLoggedIn = false;
    saveState();
    checkAuth();
}

// --- UI Helpers ---
function showSection(id) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

// --- Tournament Logic ---
function createTournament(name, sport, format, partNames) {
    const tId = appState.currentIdCounter.tournaments++;
    
    appState.tournaments.push({
        id: tId,
        name: name,
        sport: sport,
        format: format,
        status: 'active'
    });

    const partIds = [];
    partNames.forEach(pName => {
        const pId = appState.currentIdCounter.participants++;
        appState.participants.push({
            id: pId,
            tournament_id: tId,
            name: pName
        });
        partIds.push(pId);
    });

    // Generate Matches
    if (format === 'Knockout') {
        const rounds = Math.ceil(Math.log2(partIds.length));
        // Shuffle participants
        for (let i = partIds.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [partIds[i], partIds[j]] = [partIds[j], partIds[i]];
        }

        let matches = [];
        // Round 1
        for (let i = 0; i < partIds.length; i += 2) {
            const mId = appState.currentIdCounter.matches++;
            appState.matches.push({
                id: mId,
                tournament_id: tId,
                round: 1,
                participant1_id: partIds[i],
                participant2_id: partIds[i+1] || null,
                score1: 0,
                score2: 0,
                status: 'pending',
                next_match_id: null
            });
            matches.push(mId);
        }

        let prev_round_matches = matches;
        for (let r = 2; r <= rounds; r++) {
            let current_round_matches = [];
            for (let i = 0; i < prev_round_matches.length; i += 2) {
                const mId = appState.currentIdCounter.matches++;
                appState.matches.push({
                    id: mId,
                    tournament_id: tId,
                    round: r,
                    participant1_id: null,
                    participant2_id: null,
                    score1: 0,
                    score2: 0,
                    status: 'pending',
                    next_match_id: null
                });
                current_round_matches.push(mId);

                // Update previous matches
                let m1 = appState.matches.find(m => m.id === prev_round_matches[i]);
                if (m1) m1.next_match_id = mId;
                
                if (i + 1 < prev_round_matches.length) {
                    let m2 = appState.matches.find(m => m.id === prev_round_matches[i+1]);
                    if (m2) m2.next_match_id = mId;
                }
            }
            prev_round_matches = current_round_matches;
        }

    } else if (format === 'League') {
        // Double round robin
        const n = partIds.length;
        let matchday = 1;
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
                if (i !== j) {
                    const mId = appState.currentIdCounter.matches++;
                    appState.matches.push({
                        id: mId,
                        tournament_id: tId,
                        round: matchday,
                        participant1_id: partIds[i],
                        participant2_id: partIds[j],
                        score1: 0,
                        score2: 0,
                        status: 'pending',
                        next_match_id: null
                    });
                }
            }
            matchday++;
        }
    }

    saveState();
    document.getElementById('create-form').reset();
    loadTournaments();
}

function loadTournaments() {
    const list = document.getElementById('tournaments-list');
    list.innerHTML = '';
    
    // Reverse for descending order
    [...appState.tournaments].reverse().forEach(t => {
        const div = document.createElement('div');
        div.className = 'tournament-card';
        div.innerHTML = `<strong>${t.name}</strong> - ${t.sport} (${t.format})`;
        div.onclick = () => viewTournament(t.id);
        list.appendChild(div);
    });
}

let currentTournamentId = null;

function viewTournament(id) {
    currentTournamentId = id;
    const tournament = appState.tournaments.find(t => t.id === id);
    const participants = appState.participants.filter(p => p.tournament_id === id);
    const matches = appState.matches.filter(m => m.tournament_id === id).sort((a,b) => a.round - b.round || a.id - b.id);
    
    if (tournament) {
        document.getElementById('view-title').textContent = `${tournament.name} - ${tournament.sport}`;
        const area = document.getElementById('printable-area');
        area.innerHTML = '';

        if (tournament.format === 'Knockout') {
            renderKnockout(area, matches, participants);
        } else {
            renderLeague(area, matches, participants);
        }

        showSection('view-section');
    }
}

// --- Render Logic ---
function getParticipantName(id, participants) {
    if (!id) return 'TBD';
    const p = participants.find(x => x.id === id);
    return p ? p.name : 'Unknown';
}

function renderKnockout(container, matches, participants) {
    const roundsMap = {};
    matches.forEach(m => {
        if(!roundsMap[m.round]) roundsMap[m.round] = [];
        roundsMap[m.round].push(m);
    });

    const bracketDiv = document.createElement('div');
    bracketDiv.className = 'bracket';

    Object.keys(roundsMap).forEach(r => {
        const roundDiv = document.createElement('div');
        roundDiv.className = 'round';
        
        roundsMap[r].forEach(m => {
            const matchDiv = document.createElement('div');
            matchDiv.className = 'match';
            
            const p1 = getParticipantName(m.participant1_id, participants);
            const p2 = getParticipantName(m.participant2_id, participants);
            
            const isCompleted = m.status === 'completed';
            
            matchDiv.innerHTML = `
                <div class="participant">
                    <span>${p1}</span>
                    <input type="number" class="score-input" value="${m.score1}" data-id="${m.id}" data-p="1" ${isCompleted?'disabled':''}>
                </div>
                <div class="participant">
                    <span>${p2}</span>
                    <input type="number" class="score-input" value="${m.score2}" data-id="${m.id}" data-p="2" ${isCompleted?'disabled':''}>
                </div>
                ${!isCompleted && m.participant1_id && m.participant2_id ? `<button style="width:100%; padding:0.2rem; margin-top:0.5rem; font-size:0.8rem;" onclick="updateMatch(${m.id})">Save</button>` : ''}
            `;
            roundDiv.appendChild(matchDiv);
        });
        bracketDiv.appendChild(roundDiv);
    });

    container.appendChild(bracketDiv);
}

function renderLeague(container, matches, participants) {
    const standings = {};
    participants.forEach(p => {
        standings[p.id] = { name: p.name, pld: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    });

    matches.forEach(m => {
        if (m.status === 'completed') {
            const p1 = standings[m.participant1_id];
            const p2 = standings[m.participant2_id];
            
            p1.pld++; p2.pld++;
            p1.gf += m.score1; p1.ga += m.score2;
            p2.gf += m.score2; p2.ga += m.score1;

            if (m.score1 > m.score2) {
                p1.w++; p2.l++; p1.pts += 3;
            } else if (m.score1 < m.score2) {
                p2.w++; p1.l++; p2.pts += 3;
            } else {
                p1.d++; p2.d++; p1.pts += 1; p2.pts += 1;
            }
        }
    });

    const tableArr = Object.values(standings).sort((a, b) => {
        if(b.pts !== a.pts) return b.pts - a.pts;
        return (b.gf - b.ga) - (a.gf - a.ga);
    });

    const tableDiv = document.createElement('div');
    tableDiv.innerHTML = `
        <h3 class="mb-1">Standings</h3>
        <div class="table-responsive">
            <table class="league-table mb-2">
                <tr><th>Team</th><th>Pld</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr>
                ${tableArr.map(row => `
                    <tr>
                        <td>${row.name}</td>
                        <td>${row.pld}</td>
                        <td>${row.w}</td>
                        <td>${row.d}</td>
                        <td>${row.l}</td>
                        <td>${row.gf}</td>
                        <td>${row.ga}</td>
                        <td>${row.gf - row.ga}</td>
                        <td><strong>${row.pts}</strong></td>
                    </tr>
                `).join('')}
            </table>
        </div>
        <h3 class="mb-1">Matches</h3>
    `;

    const matchesDiv = document.createElement('div');
    matchesDiv.className = 'matches-grid';

    matches.forEach(m => {
        const div = document.createElement('div');
        div.className = 'glass';
        div.style.padding = '1rem';
        const p1 = getParticipantName(m.participant1_id, participants);
        const p2 = getParticipantName(m.participant2_id, participants);
        const isCompleted = m.status === 'completed';

        div.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <span>${p1} vs ${p2}</span>
                <div>
                    <input type="number" class="score-input" value="${m.score1}" id="s1-${m.id}" ${isCompleted?'disabled':''}>
                    -
                    <input type="number" class="score-input" value="${m.score2}" id="s2-${m.id}" ${isCompleted?'disabled':''}>
                </div>
            </div>
            ${!isCompleted ? `<button style="margin-top:0.5rem; width:100%" onclick="updateLeagueMatch(${m.id})">Save Score</button>` : ''}
        `;
        matchesDiv.appendChild(div);
    });

    container.appendChild(tableDiv);
    container.appendChild(matchesDiv);
}

// --- Match Update Logic ---
function processMatchUpdate(id, s1, s2) {
    const match = appState.matches.find(m => m.id === id);
    if (!match) return;

    match.score1 = s1;
    match.score2 = s2;
    match.status = 'completed';

    if (match.next_match_id) {
        if (s1 === s2) {
            alert("Knockout matches cannot end in a draw.");
            match.status = 'pending';
            return;
        }
        
        const winnerId = (s1 > s2) ? match.participant1_id : match.participant2_id;
        const nextMatch = appState.matches.find(m => m.id === match.next_match_id);
        
        if (nextMatch) {
            if (!nextMatch.participant1_id) {
                nextMatch.participant1_id = winnerId;
            } else {
                nextMatch.participant2_id = winnerId;
            }
        }
    }

    saveState();
    viewTournament(currentTournamentId);
}

function updateMatch(id) {
    const inputs = document.querySelectorAll(`input[data-id="${id}"]`);
    let s1 = 0, s2 = 0;
    inputs.forEach(i => {
        if(i.dataset.p == "1") s1 = parseInt(i.value) || 0;
        if(i.dataset.p == "2") s2 = parseInt(i.value) || 0;
    });

    processMatchUpdate(id, s1, s2);
}

function updateLeagueMatch(id) {
    const s1 = parseInt(document.getElementById(`s1-${id}`).value) || 0;
    const s2 = parseInt(document.getElementById(`s2-${id}`).value) || 0;

    processMatchUpdate(id, s1, s2);
}

function downloadPDF() {
    const element = document.getElementById('printable-area');
    const opt = {
      margin:       0.5,
      filename:     'tournament.pdf',
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2 },
      jsPDF:        { unit: 'in', format: 'letter', orientation: 'landscape' }
    };
    html2pdf().set(opt).from(element).save();
}
