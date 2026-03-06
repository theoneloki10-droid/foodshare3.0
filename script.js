let donations = JSON.parse(localStorage.getItem('foodshare_donations')) || [];
let userStats = JSON.parse(localStorage.getItem('foodshare_userstats')) || {};
let impactChartInstance = null;
let selectedRecycleBatchId = null;
let leaderboardVisible = false;

// Active user state management
let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {

    setupInitialView();

    // Login Form Submission
    document.getElementById('loginForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const email = this.querySelector('input[type="email"]').value;
        const password = this.querySelector('input[type="password"]').value;

        if (email && password) {
            currentUser = email.split('@')[0]; // Extract username from email
            if (!userStats[currentUser]) {
                userStats[currentUser] = { points: 0, roles: {} };
            }
            saveStats();
            handleLoginSuccess();
            updatePointsDisplay();
            showToast(`Welcome securely! Logged in as ${currentUser}.`, 'success');
        } else {
            showToast('Please provide valid credentials.', 'warning');
        }
    });

    // 1. DONOR FORM SUBMISSION
    document.getElementById('donorForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const foodType = this.querySelector('select').value;
        const qty = this.querySelector('input[placeholder="Food Quantity (People)"]').value;
        const expiryTime = this.querySelector('input[type="time"]').value;
        const contactNumber = this.querySelector('input[placeholder="Contact Number"]').value;

        const newDonation = {
            id: Date.now().toString(),
            donorId: currentUser,
            phone: contactNumber,
            foodType: foodType,
            qty: qty,
            time: expiryTime,
            status: 'available',
            claimedBy: null
        };

        donations.push(newDonation);
        saveDonations();

        // Reward Donor
        updateUserPoints(currentUser, 10); // 10 points per donation

        showToast(`Live donation registered successfully! +10 Points!`, 'success');
        this.reset();

        // Update Stats
        updateStats(parseInt(qty));

        // Refresh Donor UI
        renderDonorHistory();
    });

    // 2. RECEIVER FORM LOGIC
    document.getElementById('receiverForm').addEventListener('submit', function (e) { e.preventDefault(); });

    // 3. FARMER FORM SUBMISSION
    document.getElementById('farmerForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (!selectedRecycleBatchId) {
            showToast('Please select a Recycle Slot from the right panel first!', 'warning');
            return;
        }

        const method = document.getElementById('farmerRecycleMethod').value;
        showToast(`Recycle batch reserved for ${method}.`, 'success');

        const donationIndex = donations.findIndex(d => d.id === selectedRecycleBatchId);
        if (donationIndex > -1) {
            donations[donationIndex].status = 'recycled';
            donations[donationIndex].claimedBy = currentUser;
            donations[donationIndex].recycleMethod = method;
            saveDonations();

            // Reward Farmer
            updateUserPoints(currentUser, 15); // Points for recycling
        }

        selectedRecycleBatchId = null;
        renderFarmerSlots();
        renderFarmerHistory();

        this.reset();
        if (impactChartInstance) {
            let datasetIndex = method === 'compost' ? 1 : method === 'animal-feed' ? 2 : 3;
            impactChartInstance.data.datasets[0].data[datasetIndex] += 10;
            impactChartInstance.update();
        }
    });

    // Handle Input icons focus states safely
    const inputs = document.querySelectorAll('input, select');
    inputs.forEach(input => {
        input.addEventListener('focus', function () {
            if (this.previousElementSibling && this.previousElementSibling.tagName === 'I') {
                this.previousElementSibling.style.color = 'var(--primary-light)';
                this.previousElementSibling.style.opacity = '1';
            }
        });
        input.addEventListener('blur', function () {
            if (this.previousElementSibling && this.previousElementSibling.tagName === 'I') {
                this.previousElementSibling.style.color = 'var(--text-dark)';
                this.previousElementSibling.style.opacity = '0.6';
            }
        });
    });
});


// App Flow Management
function setupInitialView() {
    document.getElementById('authScreen').style.display = 'flex';
    document.getElementById('roleSelection').style.display = 'none';
    document.getElementById('mainAppArea').style.display = 'none';

    document.getElementById('donorView').style.display = 'none';
    document.getElementById('receiverView').style.display = 'none';
    document.getElementById('farmerView').style.display = 'none';
}

function handleLoginSuccess() {
    document.getElementById('authScreen').style.display = 'none';
    document.getElementById('roleSelection').style.display = 'flex';
    document.getElementById('mainAppArea').style.display = 'none';
    document.getElementById('loggedInUser').innerText = currentUser.charAt(0).toUpperCase() + currentUser.slice(1);
}

function logout() {
    currentUser = null;
    showToast('You have been securely logged out.', 'info');
    setupInitialView();
    // Reset login form
    const logForm = document.getElementById('loginForm');
    if (logForm) logForm.reset();
}

function selectRole(role) {
    document.getElementById('roleSelection').style.display = 'none';
    document.getElementById('mainAppArea').style.display = 'block';

    const views = document.querySelectorAll('.role-view');
    views.forEach(v => v.style.display = 'none');
    document.getElementById(`${role}View`).style.display = 'block';

    showToast(`Loaded ${role.charAt(0).toUpperCase() + role.slice(1)} Dashboard`, 'info');

    // INITIALIZE SPECIFIC ROLE DATA
    if (role === 'donor') {
        renderDonorHistory();
    } else if (role === 'receiver') {
        renderAvailableDonations();
        renderReceiverClaimHistory();
    } else if (role === 'farmer') {
        renderFarmerSlots();
        renderFarmerHistory();
        setTimeout(() => initChart(), 150);
    }
}

function goBackToRoles() {
    document.getElementById('mainAppArea').style.display = 'none';
    document.getElementById('roleSelection').style.display = 'flex';
}

// Data Management
function saveDonations() {
    localStorage.setItem('foodshare_donations', JSON.stringify(donations));
}

function saveStats() {
    localStorage.setItem('foodshare_userstats', JSON.stringify(userStats));
}

function updateUserPoints(user, amount) {
    if (!userStats[user]) userStats[user] = { points: 0 };
    userStats[user].points += amount;
    saveStats();
    if (user === currentUser) updatePointsDisplay();
}

function updatePointsDisplay() {
    const el = document.getElementById('userPoints');
    if (el && currentUser) {
        el.innerText = userStats[currentUser].points;
    }
}

function toggleLeaderboard() {
    leaderboardVisible = !leaderboardVisible;
    const section = document.getElementById('leaderboardSection');
    if (section) {
        section.style.display = leaderboardVisible ? 'block' : 'none';
        if (leaderboardVisible) renderLeaderboard();
    }
}

function renderLeaderboard() {
    const container = document.getElementById('leaderboardBody');
    if (!container) return;
    container.innerHTML = '';

    const sortedUsers = Object.entries(userStats)
        .sort(([, a], [, b]) => b.points - a.points)
        .slice(0, 5); // Top 5

    if (sortedUsers.length === 0) {
        container.innerHTML = '<p style="opacity: 0.7; text-align: center;">No rankings available yet.</p>';
        return;
    }

    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.innerHTML = `
        <tr style="border-bottom: 1px solid rgba(255,255,255,0.1); opacity: 0.7; font-size: 0.8rem;">
            <th style="padding: 10px; text-align: left;">Rank</th>
            <th style="padding: 10px; text-align: left;">User</th>
            <th style="padding: 10px; text-align: right;">Ecological Points</th>
        </tr>
    `;

    sortedUsers.forEach(([username, stats], index) => {
        const row = document.createElement('tr');
        row.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';
        row.innerHTML = `
            <td style="padding: 10px; font-weight: bold;">${index + 1} ${medal}</td>
            <td style="padding: 10px; text-transform: capitalize;">${username}</td>
            <td style="padding: 10px; text-align: right; color: var(--primary-light); font-weight: bold;">${stats.points}</td>
        `;
        table.appendChild(row);
    });
    container.appendChild(table);
}

function isExpired(timeStr) {
    if (!timeStr) return false;
    const now = new Date();
    const currentHours = now.getHours().toString().padStart(2, '0');
    const currentMinutes = now.getMinutes().toString().padStart(2, '0');
    const currentTimeStr = `${currentHours}:${currentMinutes}`;
    return timeStr <= currentTimeStr; // basic 24h string comparison
}

// Render Logic
function renderDonorHistory() {
    const list = document.getElementById('donorHistoryList');
    if (!list) return;
    list.innerHTML = ''; // clear

    const myDonations = donations.filter(d => d.donorId === currentUser).reverse();

    if (myDonations.length === 0) {
        list.innerHTML = `<li class="notify-item info">You have no active or completed donations yet.</li>`;
        return;
    }

    myDonations.forEach(donation => {
        const li = document.createElement('li');
        if (donation.status === 'claimed') {
            li.className = `notify-item success`;
            li.innerHTML = `<i class="fa-solid fa-check-circle"></i> ${donation.qty} Meals (${donation.foodType}) - Claimed by ${donation.claimedBy}`;
        } else if (donation.status === 'recycled') {
            li.className = `notify-item success`;
            li.innerHTML = `<i class="fa-solid fa-recycle"></i> ${donation.qty} Meals (${donation.foodType}) - Recycled for ${donation.recycleMethod} by ${donation.claimedBy}`;
        } else if (isExpired(donation.time)) {
            li.className = `notify-item warning`;
            li.innerHTML = `<i class="fa-solid fa-clock"></i> ${donation.qty} Meals (${donation.foodType}) - Expired & Sent to Recycle`;
        } else {
            li.className = `notify-item info`;
            li.innerHTML = `<i class="fa-solid fa-spinner"></i> ${donation.qty} Meals (${donation.foodType}) - Awaiting Volunteer (Expiry: ${donation.time})`;
        }
        list.appendChild(li);
    });
}

function renderAvailableDonations() {
    const list = document.getElementById('availableDonationsList');
    if (!list) return;
    list.innerHTML = '';

    const available = donations.filter(d => d.status === 'available' && !isExpired(d.time)).reverse();

    if (available.length === 0) {
        list.innerHTML = `<li class="notify-item info">No food batches are currently available.</li>`;
        return;
    }

    available.forEach(donation => {
        const li = document.createElement('li');
        li.className = `notify-item new`;
        li.style.justifyContent = 'space-between';

        li.innerHTML = `
            <div>
                <i class="fa-solid fa-box"></i> 
                <strong>${donation.qty} Meals (${donation.foodType})</strong><br>
                <span style="font-size:0.85rem; opacity:0.8;">Donor: ${donation.donorId} | Expiry: ${donation.time}</span>
            </div>
            <button class="btn-primary" style="width:auto; padding:8px 15px; font-size:0.85rem;" onclick="claimDonation('${donation.id}')">Claim</button>
        `;
        list.appendChild(li);
    });
}

function renderReceiverClaimHistory() {
    const list = document.getElementById('receiverClaimHistory');
    if (!list) return;
    list.innerHTML = '';

    const myClaims = donations.filter(d => d.claimedBy === currentUser).reverse();

    if (myClaims.length === 0) {
        list.innerHTML = `<li class="notify-item info">You have not claimed any batches yet.</li>`;
        return;
    }

    myClaims.forEach(claim => {
        const li = document.createElement('li');
        li.className = `notify-item success`;
        li.innerHTML = `
            <div>
                <i class="fa-solid fa-check-circle"></i> Successfully claimed ${claim.qty} Meals from ${claim.donorId}.<br>
                <span style="font-size:0.85rem; opacity:0.9; margin-left:26px;"><i class="fa-solid fa-phone" style="width: auto; margin-right: 5px;"></i>Contact Donor: <b>${claim.phone || 'N/A'}</b></span>
            </div>
        `;
        list.appendChild(li);
    });
}

window.claimDonation = function (id) {
    const donationIndex = donations.findIndex(d => d.id === id);
    if (donationIndex > -1) {
        donations[donationIndex].status = 'claimed';
        donations[donationIndex].claimedBy = currentUser;
        saveDonations();

        // Reward Receiver
        updateUserPoints(currentUser, 20); // 20 points per claim

        showToast('Donation Claimed Successfully! +20 Points!', 'success');

        // Refresh Receiver UI
        renderAvailableDonations();
        renderReceiverClaimHistory();
    }
}

function renderFarmerSlots() {
    const list = document.getElementById('recycleSlotsList');
    if (!list) return;
    list.innerHTML = '';

    const expired = donations.filter(d => d.status === 'available' && isExpired(d.time)).reverse();

    if (expired.length === 0) {
        list.innerHTML = `<p style="padding: 10px; opacity:0.8;">No expired food batches currently queued.</p>`;
        return;
    }

    expired.forEach(donation => {
        const div = document.createElement('div');
        div.className = 'recycle-slot-card';
        div.onclick = function () { selectRecycleSlot(this, donation.id); };

        div.innerHTML = `
            <div class="slot-header">
                <span class="badge red">Expired</span>
                <strong>${donation.foodType.toUpperCase()} Batch (${donation.qty} meals)</strong>
            </div>
            <div class="slot-body">
                <p><i class="fa-solid fa-user"></i> From: ${donation.donorId}</p>
                <p><i class="fa-solid fa-clock"></i> Expired at ${donation.time}</p>
            </div>
        `;
        list.appendChild(div);
    });
}

function renderFarmerHistory() {
    const list = document.getElementById('farmerRecycleHistory');
    if (!list) return;
    list.innerHTML = '';

    const myRecycled = donations.filter(d => d.claimedBy === currentUser && d.status === 'recycled').reverse();

    if (myRecycled.length === 0) {
        list.innerHTML = `<li class="notify-item info">You have no recycling records yet.</li>`;
        return;
    }

    myRecycled.forEach(batch => {
        const li = document.createElement('li');
        li.className = `notify-item success`;
        li.innerHTML = `
            <div>
                <i class="fa-solid fa-check-circle"></i> Recycled <strong>${batch.qty} Meals (${batch.foodType})</strong><br>
                <span style="font-size:0.85rem; opacity:0.9; margin-left:26px;"><i class="fa-solid fa-leaf" style="width: auto; margin-right: 5px;"></i>Method: <b>${batch.recycleMethod}</b> | From: ${batch.donorId}</span>
            </div>
        `;
        list.appendChild(li);
    });
}

// Chart Initialization (Farmer Only)
function initChart() {
    if (impactChartInstance !== null) return;
    const ctx = document.getElementById('impactChart').getContext('2d');
    impactChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Total Expiry Handled', 'Composted', 'Animal Feed', 'Bio Gas'],
            datasets: [{
                data: [0, 0, 0, 0],
                backgroundColor: ['#6a0dad', '#ffcc00', '#00ff66', '#ff4dff'],
                borderWidth: 0, hoverOffset: 10
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '70%',
            plugins: {
                legend: { position: 'right', labels: { color: '#ffffff', font: { family: 'Inter', size: 12 } } }
            }
        }
    });
}

// Farmer Recycle Slot Selection
function selectRecycleSlot(element, batchId) {
    document.querySelectorAll('.recycle-slot-card').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');
    selectedRecycleBatchId = batchId;
    const title = element.querySelector('strong').innerText;
    showToast(`Locked target: ${title}. Choose method and reserve!`, 'info');
}

// Receiver Legacy actions
function handleAction(actionName) {
    if (actionName === 'Claim Active Donation') {
        // Find first available and claim it automatically for legacy button
        const firstAvailable = donations.find(d => d.status === 'available');
        if (firstAvailable) {
            claimDonation(firstAvailable.id);
        } else {
            showToast('No active donations near you available to auto-claim.', 'warning');
        }
    }
}

// Universal DOM helpers
function updateStats(qtyAdded) {
    const mealEl = document.getElementById('statMeals');
    const co2El = document.getElementById('statCo2');
    if (mealEl && co2El) {
        const currentMeals = parseInt(mealEl.innerText.replace(/,/g, ''));
        const currentCo2 = parseInt(co2El.innerText.replace(/,/g, ''));
        mealEl.innerText = (currentMeals + qtyAdded).toLocaleString();
        co2El.innerText = (currentCo2 + Math.floor(qtyAdded * 0.4)) + " kg";
    }
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    let iconClass = type === 'success' ? 'fa-solid fa-check-circle' : (type === 'warning' ? 'fa-solid fa-exclamation-triangle' : 'fa-solid fa-info-circle');
    toast.innerHTML = `<i class="${iconClass}"></i><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3300);
}
