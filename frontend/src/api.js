import axios from 'axios';

const API_BASE_URL = '/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

// Inject JWT token into requests
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('campus_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 token expiry gracefully
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const url = error.config?.url || '';
      if (!url.includes('/auth/login') && !url.includes('/auth/demo-accounts')) {
        localStorage.removeItem('campus_token');
        window.dispatchEvent(new CustomEvent('campus:auth-expired'));
      }
    }
    return Promise.reject(error);
  }
);

// Non-blocking real-time event dispatcher (compatible with single-threaded PHP dev server & production)
export class RealtimeStream {
  constructor(token, onEvent, onError) {
    this.token = token;
    this.onEvent = onEvent;
    this.onError = onError;
    this.pollInterval = null;
    this.lastEventId = -1; // -1 instructs server to return current tail pointer
    this.isFetching = false;
    this.stopped = false;
    this.start();
  }

  async fetchEvents() {
    if (this.isFetching || this.stopped) return;
    this.isFetching = true;

    try {
      const res = await apiClient.get(`/events/poll?since_id=${this.lastEventId}`);
      if (this.stopped) return;

      if (res.data?.success) {
        if (typeof res.data.latest_id === 'number' && this.lastEventId < 0) {
          this.lastEventId = res.data.latest_id;
          return;
        }
        if (Array.isArray(res.data.events)) {
          res.data.events.forEach((ev) => {
            if (ev.id > this.lastEventId) {
              this.lastEventId = ev.id;
            }
            this.onEvent(ev.event, ev.data);
          });
        }
        if (typeof res.data.latest_id === 'number' && res.data.latest_id > this.lastEventId) {
          this.lastEventId = res.data.latest_id;
        }
      }
    } catch (e) {
      if (this.onError) this.onError(e);
    } finally {
      this.isFetching = false;
    }
  }

  start() {
    this.fetchEvents();
    this.pollInterval = setInterval(() => {
      this.fetchEvents();
    }, 1500);
  }

  disconnect() {
    this.stopped = true;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }
}
