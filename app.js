// Constants
const DEFAULT_API_KEY = 'AIzaSyAV0MH74cSE8_gTEsfLsM4ZD18IZzQCGpA'; // Provided by user
let nextPageToken = '';
let allVideos = [];
let isFetching = false;
let channelId = '';

// DOM Elements
const apiKeyInput = document.getElementById('api-key');
const channelInput = document.getElementById('channel-input');
const fetchBtn = document.getElementById('fetch-btn');
const resultsSection = document.getElementById('results-section');
const videoGrid = document.getElementById('video-grid');
const loadingIndicator = document.getElementById('loading-indicator');
const selectAllCheckbox = document.getElementById('select-all');
const exportBtn = document.getElementById('export-btn');
const selectedCountSpan = document.getElementById('selected-count');
const searchFilter = document.getElementById('search-filter');
const toggleKeyBtn = document.getElementById('toggle-key-visibility');
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings');
const saveSettingsBtn = document.getElementById('save-settings');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    // Load saved API key or use default
    const savedKey = localStorage.getItem('yt_api_key');
    apiKeyInput.value = savedKey || DEFAULT_API_KEY;

    // Event Listeners
    fetchBtn.addEventListener('click', startFetch);
    toggleKeyBtn.addEventListener('click', toggleKeyVisibility);
    selectAllCheckbox.addEventListener('change', toggleSelectAll);
    exportBtn.addEventListener('click', exportVideos);
    searchFilter.addEventListener('input', filterVideos);

    // Settings Modal
    settingsBtn.addEventListener('click', () => settingsModal.classList.remove('hidden'));
    closeSettingsBtn.addEventListener('click', () => settingsModal.classList.add('hidden'));
    saveSettingsBtn.addEventListener('click', () => {
        localStorage.setItem('yt_api_key', apiKeyInput.value);
        settingsModal.classList.add('hidden');
        showToast('Settings saved', 'success');
    });

    // Close modal on outside click
    settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) settingsModal.classList.add('hidden');
    });
});

function toggleKeyVisibility() {
    const type = apiKeyInput.getAttribute('type');
    apiKeyInput.setAttribute('type', type === 'password' ? 'text' : 'password');
    toggleKeyBtn.querySelector('i').className = type === 'password' ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
}

async function startFetch() {
    const input = channelInput.value.trim();
    const apiKey = apiKeyInput.value.trim();

    if (!input) {
        showToast('Please enter a channel URL or ID', 'error');
        return;
    }
    if (!apiKey) {
        showToast('Please enter an API Key', 'error');
        return;
    }

    // Reset state
    allVideos = [];
    nextPageToken = '';
    videoGrid.innerHTML = '';
    resultsSection.classList.remove('hidden');
    loadingIndicator.classList.remove('hidden');
    fetchBtn.disabled = true;
    fetchBtn.innerHTML = '<div class="spinner" style="width:20px;height:20px;margin:0;border-width:2px;"></div> Fetching...';

    try {
        // 1. Get Channel ID (uploads playlist ID)
        const uploadsPlaylistId = await getChannelUploadsId(input, apiKey);

        // 2. Fetch Videos
        await fetchVideos(uploadsPlaylistId, apiKey);

    } catch (error) {
        console.error(error);
        showToast(error.message, 'error');
        loadingIndicator.classList.add('hidden');
    } finally {
        fetchBtn.disabled = false;
        fetchBtn.innerHTML = '<span>Fetch Videos</span><i class="fa-solid fa-arrow-right"></i>';
    }
}

async function getChannelUploadsId(input, apiKey) {
    let id = input;
    let url = `https://www.googleapis.com/youtube/v3/channels?part=contentDetails,snippet&key=${apiKey}`;

    // Check if input is a URL
    if (input.includes('youtube.com') || input.includes('youtu.be')) {
        if (input.includes('/channel/')) {
            id = input.split('/channel/')[1].split('/')[0];
            url += `&id=${id}`;
        } else if (input.includes('@')) {
            const handle = input.split('@')[1].split('/')[0];
            url += `&forHandle=@${handle}`;
        } else if (input.includes('/user/')) {
            const user = input.split('/user/')[1].split('/')[0];
            url += `&forUsername=${user}`;
        } else {
            // Fallback for custom URLs without /user/ or /channel/ (less common now)
            // Try searching if it looks like a name, otherwise assume ID if it's raw
            // For now, let's assume if it's not one of the above, it might be a custom URL part or ID
            // Simplest is to ask user for ID if URL parsing fails, but let's try handle search
            const handle = input.split('/').pop();
            url += `&forHandle=@${handle}`;
        }
    } else {
        // Assume it's an ID if it starts with UC, otherwise try handle
        if (input.startsWith('UC')) {
            url += `&id=${input}`;
        } else {
            url += `&forHandle=@${input}`;
        }
    }

    const response = await fetch(url);
    const data = await response.json();

    if (!data.items || data.items.length === 0) {
        throw new Error('Channel not found. Please check the URL/ID.');
    }

    const channel = data.items[0];

    // Update UI with channel info
    document.getElementById('channel-title').textContent = channel.snippet.title;
    document.getElementById('channel-avatar').src = channel.snippet.thumbnails.default.url;

    return channel.contentDetails.relatedPlaylists.uploads;
}

async function fetchVideos(playlistId, apiKey) {
    isFetching = true;

    const fetchPage = async (token = '') => {
        const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${playlistId}&key=${apiKey}&pageToken=${token}`;

        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch videos');

        const data = await response.json();

        const newVideos = data.items.map(item => ({
            id: item.snippet.resourceId.videoId,
            title: item.snippet.title,
            thumbnail: item.snippet.thumbnails.medium?.url || item.snippet.thumbnails.default?.url,
            date: new Date(item.snippet.publishedAt).toLocaleDateString(),
            selected: false
        }));

        allVideos = [...allVideos, ...newVideos];
        renderVideos(newVideos);
        updateStats();

        if (data.nextPageToken) {
            // Continue fetching recursively
            // Note: For very large channels, we might want to pause or implement "Load More"
            // But requirement says "fetch all", so we continue.
            // To avoid blocking UI too long, we can use setTimeout
            setTimeout(() => fetchPage(data.nextPageToken), 100);
        } else {
            isFetching = false;
            loadingIndicator.classList.add('hidden');
            showToast(`Finished! Found ${allVideos.length} videos.`, 'success');
        }
    };

    await fetchPage();
}

function renderVideos(videos) {
    const fragment = document.createDocumentFragment();

    videos.forEach(video => {
        const card = document.createElement('div');
        card.className = 'video-card';
        card.dataset.id = video.id;
        card.onclick = (e) => toggleSelection(video.id, e);

        card.innerHTML = `
            <div class="thumbnail-container">
                <img src="${video.thumbnail}" alt="${video.title}" loading="lazy">
                <div class="card-checkbox">
                    <label class="checkbox-wrapper">
                        <input type="checkbox" ${video.selected ? 'checked' : ''}>
                        <span class="checkmark"></span>
                    </label>
                </div>
            </div>
            <div class="card-content">
                <h3 class="video-title" title="${video.title}">${video.title}</h3>
                <div class="video-meta">
                    <span>${video.date}</span>
                    <a href="https://youtu.be/${video.id}" target="_blank" onclick="event.stopPropagation()">
                        <i class="fa-solid fa-external-link-alt"></i>
                    </a>
                </div>
            </div>
        `;
        fragment.appendChild(card);
    });

    videoGrid.appendChild(fragment);
}

function toggleSelection(videoId, event) {
    // Prevent triggering when clicking the external link
    if (event.target.closest('a')) return;

    const video = allVideos.find(v => v.id === videoId);
    if (video) {
        video.selected = !video.selected;

        // Update UI
        const card = document.querySelector(`.video-card[data-id="${videoId}"]`);
        const checkbox = card.querySelector('input[type="checkbox"]');

        if (video.selected) {
            card.classList.add('selected');
            checkbox.checked = true;
        } else {
            card.classList.remove('selected');
            checkbox.checked = false;
        }

        updateStats();
    }
}

function toggleSelectAll() {
    const isSelected = selectAllCheckbox.checked;
    const visibleVideos = getVisibleVideos();

    visibleVideos.forEach(video => {
        video.selected = isSelected;
        const card = document.querySelector(`.video-card[data-id="${video.id}"]`);
        if (card) {
            const checkbox = card.querySelector('input[type="checkbox"]');
            checkbox.checked = isSelected;
            if (isSelected) card.classList.add('selected');
            else card.classList.remove('selected');
        }
    });

    updateStats();
}

function filterVideos() {
    const query = searchFilter.value.toLowerCase();
    const cards = document.querySelectorAll('.video-card');

    cards.forEach(card => {
        const title = card.querySelector('.video-title').textContent.toLowerCase();
        if (title.includes(query)) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

function getVisibleVideos() {
    const query = searchFilter.value.toLowerCase();
    return allVideos.filter(v => v.title.toLowerCase().includes(query));
}

function updateStats() {
    const selectedCount = allVideos.filter(v => v.selected).length;
    selectedCountSpan.textContent = selectedCount;
    exportBtn.disabled = selectedCount === 0;
    document.getElementById('video-count-display').textContent = `${allVideos.length} videos found`;
}

function exportVideos() {
    const selectedVideos = allVideos.filter(v => v.selected);
    if (selectedVideos.length === 0) return;

    const content = selectedVideos.map(v => `https://www.youtube.com/watch?v=${v.id}`).join('\n');

    try {
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `youtube_links_${dateStr}.txt`;

        // Try using File constructor first (modern browsers)
        let url;
        try {
            const file = new File([content], filename, { type: 'text/plain;charset=utf-8' });
            url = URL.createObjectURL(file);
        } catch (e) {
            // Fallback to Blob
            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            url = URL.createObjectURL(blob);
        }

        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none'; // Ensure it's not visible
        document.body.appendChild(a);
        a.click();

        // Cleanup
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);

        showToast(`Exported ${selectedVideos.length} links!`, 'success');
        console.log(`Export initiated: ${filename}`);
    } catch (error) {
        console.error('Export failed:', error);
        showToast('Export failed. Check console.', 'error');
    }
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="fa-solid ${type === 'error' ? 'fa-circle-exclamation' : 'fa-check-circle'}"></i>
        <span>${message}</span>
    `;

    document.getElementById('toast-container').appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}
