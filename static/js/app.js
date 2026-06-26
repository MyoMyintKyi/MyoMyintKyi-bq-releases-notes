// Global state
let releaseData = null;
let activeCategory = 'All';
let searchKeyword = '';
let currentShareItem = null;

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases();
});

// Fetch release notes from backend
async function fetchReleases(forceRefresh = false) {
    const refreshBtn = document.getElementById('refreshBtn');
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    const timelineContainer = document.getElementById('timelineContainer');
    
    // Set loading state
    refreshBtn.classList.add('loading');
    refreshBtn.disabled = true;
    statusDot.className = 'status-dot loading';
    statusText.textContent = 'Syncing feed...';
    
    if (forceRefresh) {
        // Show skeleton loaders on refresh
        showSkeletons();
    }
    
    try {
        const url = forceRefresh ? '/api/releases?refresh=true' : '/api/releases';
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Failed to load data: ${response.status}`);
        }
        
        releaseData = await response.json();
        
        // Update dashboard status
        statusDot.className = 'status-dot';
        statusText.textContent = 'System Ready';
        
        const now = new Date();
        document.getElementById('syncTime').textContent = `Last sync: ${now.toLocaleTimeString()}`;
        
        // Process data & update UI
        processReleaseData();
        renderToolbarAndStats();
        renderTimeline();
        
    } catch (error) {
        console.error('Error fetching release notes:', error);
        statusDot.className = 'status-dot error';
        statusText.textContent = 'Sync failed';
        
        if (!releaseData) {
            timelineContainer.innerHTML = `
                <div class="empty-state">
                    <svg class="empty-icon" viewBox="0 0 24 24"><path d="M12,2L1,21H23L12,2M12,6L19.53,19H4.47L12,6M11,10V14H13V10H11M11,16V18H13V16H11Z"/></svg>
                    <div class="empty-title">Failed to load feed</div>
                    <div class="empty-desc">There was an issue fetching the BigQuery release notes. Please check your network connection and try again.</div>
                    <button class="btn-secondary" onclick="fetchReleases(true)">Retry Fetch</button>
                </div>
            `;
        }
    } finally {
        refreshBtn.classList.remove('loading');
        refreshBtn.disabled = false;
    }
}

// Show skeleton loaders in the timeline
function showSkeletons() {
    const timelineContainer = document.getElementById('timelineContainer');
    timelineContainer.innerHTML = `
        <div class="skeleton-card"><div class="skeleton-shimmer"></div><div class="skeleton-line header"></div><div class="skeleton-line body-1"></div><div class="skeleton-line body-2"></div><div class="skeleton-line body-3"></div><div class="skeleton-line footer"></div></div>
        <div class="skeleton-card"><div class="skeleton-shimmer"></div><div class="skeleton-line header"></div><div class="skeleton-line body-1"></div><div class="skeleton-line body-2"></div><div class="skeleton-line body-3"></div><div class="skeleton-line footer"></div></div>
        <div class="skeleton-card"><div class="skeleton-shimmer"></div><div class="skeleton-line header"></div><div class="skeleton-line body-1"></div><div class="skeleton-line body-2"></div><div class="skeleton-line body-3"></div><div class="skeleton-line footer"></div></div>
    `;
}

// Process and enrich data
function processReleaseData() {
    if (!releaseData || !releaseData.entries) return;
    
    // Add date formatting or category mapping if needed
    // Normalize category types to lowercase for styling
    releaseData.entries.forEach(entry => {
        entry.items.forEach(item => {
            item.categoryClass = item.type.toLowerCase().replace(/\s+/g, '-');
            // If class name doesn't match standard classes, map to general
            const validClasses = ['feature', 'change', 'fix', 'deprecation'];
            if (!validClasses.includes(item.categoryClass)) {
                item.categoryClass = 'general';
            }
        });
    });
}

// Render Stats & Categories List
function renderToolbarAndStats() {
    if (!releaseData || !releaseData.entries) return;
    
    const entries = releaseData.entries;
    let totalItemsCount = 0;
    const categoryCounts = {
        All: 0,
        Feature: 0,
        Change: 0,
        Fix: 0,
        Deprecation: 0,
        General: 0
    };
    
    entries.forEach(entry => {
        entry.items.forEach(item => {
            totalItemsCount++;
            categoryCounts.All++;
            
            // Map types into groups
            const type = item.type;
            if (categoryCounts.hasOwnProperty(type)) {
                categoryCounts[type]++;
            } else {
                categoryCounts.General++;
            }
        });
    });
    
    // Update simple analytics
    document.getElementById('statTotalUpdates').textContent = totalItemsCount;
    document.getElementById('statUniqueDays').textContent = entries.length;
    
    // Render category stats sidebar list with progress bars
    const categoryStatsList = document.getElementById('categoryStatsList');
    categoryStatsList.innerHTML = '';
    
    const statsToShow = ['Feature', 'Change', 'Fix', 'Deprecation', 'General'];
    const colors = {
        Feature: 'var(--color-feature)',
        Change: 'var(--color-change)',
        Fix: 'var(--color-fix)',
        Deprecation: 'var(--color-deprecation)',
        General: 'var(--color-general)'
    };
    
    statsToShow.forEach(cat => {
        const count = categoryCounts[cat] || 0;
        const percentage = totalItemsCount > 0 ? (count / totalItemsCount) * 100 : 0;
        
        const row = document.createElement('div');
        row.className = 'category-stat-row';
        row.innerHTML = `
            <div class="category-stat-labels">
                <span style="color: ${colors[cat]}; font-weight: 700;">${cat}</span>
                <span>${count} (${Math.round(percentage)}%)</span>
            </div>
            <div class="category-stat-bar-bg">
                <div class="category-stat-bar-fill" style="background-color: ${colors[cat]}; width: ${percentage}%"></div>
            </div>
        `;
        categoryStatsList.appendChild(row);
    });
    
    // Render filter pills
    const filterPills = document.getElementById('filterPills');
    filterPills.innerHTML = '';
    
    const allPills = ['All', 'Feature', 'Change', 'Fix', 'Deprecation', 'General'];
    allPills.forEach(cat => {
        const pill = document.createElement('button');
        pill.className = `filter-pill ${activeCategory === cat ? 'active' : ''}`;
        pill.innerHTML = `
            <span>${cat}</span>
            <span class="pill-count">${categoryCounts[cat] || 0}</span>
        `;
        pill.onclick = () => selectCategory(cat);
        filterPills.appendChild(pill);
    });
}

// Select category filter
function selectCategory(category) {
    activeCategory = category;
    
    // Update active pill UI
    const pills = document.querySelectorAll('.filter-pill');
    pills.forEach(pill => {
        const text = pill.querySelector('span').textContent;
        if (text === category) {
            pill.classList.add('active');
        } else {
            pill.classList.remove('active');
        }
    });
    
    renderTimeline();
}

// Search handle
function handleSearch() {
    searchKeyword = document.getElementById('searchInput').value.trim().toLowerCase();
    renderTimeline();
}

// Render Timeline Content
function renderTimeline() {
    const timelineContainer = document.getElementById('timelineContainer');
    if (!releaseData || !releaseData.entries || releaseData.entries.length === 0) {
        timelineContainer.innerHTML = `
            <div class="empty-state">
                <svg class="empty-icon" viewBox="0 0 24 24"><path d="M15.5,14h-.79l-.28-.27C15.41,12.59 16,11.11 16,9.5A6.5,6.5 0 0,0 9.5,3A6.5,6.5 0 0,0 3,9.5A6.5,6.5 0 0,0 9.5,16c1.61,0 3.09-.59 4.23-1.57l.27.28v.79l5,4.99L20.49,19l-4.99-5zm-6,0C7.01,14 5,11.99 5,9.5S7.01,5 9.5,5 14,7.01 14,9.5 11.99,14 9.5,14z"/></svg>
                <div class="empty-title">No release notes loaded</div>
                <div class="empty-desc">Refresh the feed to display notes.</div>
            </div>
        `;
        return;
    }
    
    timelineContainer.innerHTML = '';
    let renderedGroups = 0;
    let totalRenderedItems = 0;
    
    releaseData.entries.forEach(entry => {
        // Filter items
        const filteredItems = entry.items.filter(item => {
            // Category check
            const matchesCategory = (activeCategory === 'All') || (item.type === activeCategory) || (activeCategory === 'General' && !['Feature', 'Change', 'Fix', 'Deprecation'].includes(item.type));
            
            // Search keyword check
            const matchesSearch = !searchKeyword || 
                                  item.text.toLowerCase().includes(searchKeyword) || 
                                  item.type.toLowerCase().includes(searchKeyword) || 
                                  entry.date.toLowerCase().includes(searchKeyword);
            
            return matchesCategory && matchesSearch;
        });
        
        if (filteredItems.length === 0) return;
        
        renderedGroups++;
        
        // Create date group
        const groupEl = document.createElement('div');
        groupEl.className = 'timeline-group';
        
        // Date Header
        const headerEl = document.createElement('div');
        headerEl.className = 'timeline-date-header';
        headerEl.innerHTML = `
            <div class="timeline-dot"></div>
            <div class="timeline-date-badge">
                <svg viewBox="0 0 24 24">
                    <path d="M19 19H5V8H19M16 1V3H8V1H6V3H5C3.89 3 3 3.89 3 5V19A2 2 0 0,0 5 21H19A2 2 0 0,0 21 19V5C21 3.89 20.1 3 19 3H18V1M17 12H12V17H17V12Z"/>
                </svg>
                <span>${entry.date}</span>
            </div>
        `;
        groupEl.appendChild(headerEl);
        
        // Cards Container
        const cardsContainer = document.createElement('div');
        cardsContainer.className = 'timeline-cards-container';
        
        filteredItems.forEach(item => {
            totalRenderedItems++;
            const cardEl = document.createElement('div');
            cardEl.className = 'note-card';
            cardEl.id = item.id;
            
            cardEl.innerHTML = `
                <div class="card-header">
                    <span class="badge-category ${item.categoryClass}">${item.type}</span>
                    <div class="card-actions">
                        <button class="btn-icon" title="Copy text to clipboard" onclick="copyNoteText('${item.id}')">
                            <svg viewBox="0 0 24 24">
                                <path d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z"/>
                            </svg>
                        </button>
                        <button class="btn-icon" title="Open original release note" onclick="window.open('${entry.link}', '_blank')">
                            <svg viewBox="0 0 24 24">
                                <path d="M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z"/>
                            </svg>
                        </button>
                        <button class="btn-tweet-action" onclick="openTweetModal('${entry.date}', '${item.id}')">
                            <svg viewBox="0 0 24 24">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                            </svg>
                            <span>Tweet</span>
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    ${item.html}
                </div>
            `;
            cardsContainer.appendChild(cardEl);
        });
        
        groupEl.appendChild(cardsContainer);
        timelineContainer.appendChild(groupEl);
    });
    
    // Empty state for filters or search
    if (renderedGroups === 0) {
        timelineContainer.innerHTML = `
            <div class="empty-state">
                <svg class="empty-icon" viewBox="0 0 24 24"><path d="M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z"/></svg>
                <div class="empty-title">No matching notes found</div>
                <div class="empty-desc">Your search "${searchKeyword}" and category "${activeCategory}" filter did not yield any results. Try refining your parameters.</div>
                <button class="btn-secondary" onclick="clearFilters()">Reset Filters</button>
            </div>
        `;
    }
}

// Clear all inputs and filters
function clearFilters() {
    document.getElementById('searchInput').value = '';
    searchKeyword = '';
    selectCategory('All');
}

// Copy release note text to clipboard
async function copyNoteText(itemId) {
    const item = findItemById(itemId);
    if (!item) return;
    
    try {
        await navigator.clipboard.writeText(item.text);
        showToast("Text copied to clipboard!");
    } catch (err) {
        console.error('Could not copy text: ', err);
        showToast("Failed to copy text", true);
    }
}

// Find item in global releaseData state by ID
function findItemById(itemId) {
    if (!releaseData || !releaseData.entries) return null;
    
    for (let entry of releaseData.entries) {
        for (let item of entry.items) {
            if (item.id === itemId) {
                return {
                    item: item,
                    entry: entry
                };
            }
        }
    }
    return null;
}

// Tweet Composer Logic
function openTweetModal(dateStr, itemId) {
    const details = findItemById(itemId);
    if (!details) return;
    
    const { item, entry } = details;
    currentShareItem = { item, entry, date: dateStr };
    
    const tweetTextarea = document.getElementById('tweetTextarea');
    const contextDate = document.getElementById('contextDate');
    const contextBody = document.getElementById('contextBody');
    const modal = document.getElementById('tweetModal');
    
    // Update context preview cards
    contextDate.textContent = dateStr;
    contextBody.textContent = item.text;
    
    // Generate automated pre-filled message that fits X (Twitter) limits
    // Format: "BigQuery Release Note ([Date]): [Type] - [Content Summary] #BigQuery #GCP [URL]"
    const prefix = `BigQuery Release [${dateStr}] | ${item.type}: `;
    const suffix = `\n\n#BigQuery #GCP ${entry.link}`;
    
    // Calculate space left for the body summary
    const totalFixedLength = prefix.length + suffix.length;
    const maxBodyLength = 280 - totalFixedLength;
    
    let bodyText = item.text;
    if (bodyText.length > maxBodyLength) {
        bodyText = bodyText.substring(0, maxBodyLength - 3).trim() + "...";
    }
    
    tweetTextarea.value = `${prefix}${bodyText}${suffix}`;
    
    // Open modal animation
    modal.classList.add('active');
    updateCharCount();
    
    // Focus textarea
    setTimeout(() => tweetTextarea.focus(), 100);
}

function closeTweetModal() {
    const modal = document.getElementById('tweetModal');
    modal.classList.remove('active');
    currentShareItem = null;
}

function updateCharCount() {
    const tweetTextarea = document.getElementById('tweetTextarea');
    const charCountText = document.getElementById('charCountText');
    const charProgressCircle = document.getElementById('charProgressCircle');
    const btnShareTweet = document.getElementById('btnShareTweet');
    
    const text = tweetTextarea.value;
    const remaining = 280 - text.length;
    
    charCountText.textContent = remaining;
    
    // Update circular progress bar
    // Circumference = 2 * PI * r = 2 * 3.14159 * 9 = 56.54
    const circumference = 56.54;
    const percentage = Math.min(Math.max(text.length / 280, 0), 1);
    const offset = circumference - (percentage * circumference);
    charProgressCircle.style.strokeDashoffset = offset;
    
    // Style adjustments based on length
    if (remaining < 0) {
        charCountText.className = 'char-counter-text error';
        charProgressCircle.style.stroke = '#ef4444';
        btnShareTweet.disabled = true;
    } else if (remaining <= 20) {
        charCountText.className = 'char-counter-text warning';
        charProgressCircle.style.stroke = '#f59e0b';
        btnShareTweet.disabled = false;
    } else {
        charCountText.className = 'char-counter-text';
        charProgressCircle.style.stroke = '#1d9bf0';
        btnShareTweet.disabled = text.trim().length === 0;
    }
}

function sendTweet() {
    const tweetTextarea = document.getElementById('tweetTextarea');
    const text = tweetTextarea.value;
    
    if (text.length > 280 || text.trim().length === 0) return;
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank');
    closeTweetModal();
}

// Custom Premium Toast Notification System
function showToast(message, isError = false) {
    // Remove existing toasts
    const existingToasts = document.querySelectorAll('.toast-container');
    existingToasts.forEach(toast => toast.remove());
    
    const toast = document.createElement('div');
    toast.className = 'toast-container';
    toast.style.cssText = `
        position: fixed;
        bottom: 2rem;
        right: 2rem;
        background: ${isError ? 'rgba(239, 68, 68, 0.95)' : 'rgba(15, 23, 42, 0.95)'};
        backdrop-filter: blur(12px);
        color: #ffffff;
        padding: 0.85rem 1.5rem;
        border-radius: 12px;
        border: 1px solid ${isError ? 'rgba(239, 68, 68, 0.2)' : 'rgba(56, 189, 248, 0.2)'};
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5), ${isError ? 'none' : 'var(--shadow-glow)'};
        font-family: var(--font-sans);
        font-size: 0.9rem;
        font-weight: 600;
        z-index: 1000;
        transform: translateY(20px);
        opacity: 0;
        transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        display: flex;
        align-items: center;
        gap: 0.5rem;
    `;
    
    const icon = isError ? 
        `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>` :
        `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
        
    toast.innerHTML = `${icon} <span>${message}</span>`;
    document.body.appendChild(toast);
    
    // Trigger transition
    setTimeout(() => {
        toast.style.transform = 'translateY(0)';
        toast.style.opacity = '1';
    }, 50);
    
    // Remove after 3 seconds
    setTimeout(() => {
        toast.style.transform = 'translateY(20px)';
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}
