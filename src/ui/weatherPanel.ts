import { fetchCurrentWeather, findPlace, type Place } from '../weather/realWeather';
import { WEATHERS, WEATHER_LABELS, type Sky, type Weather } from '../world/sky';

const STORAGE_KEY = 'sposific.weather.v1';
const REFRESH_MS = 15 * 60 * 1000; // la vraie météo est relue tous les quarts d'heure

interface Settings {
  mode: 'real' | 'manual';
  place: Place | null;
  manual: Weather;
  night: boolean;
}

function loadSettings(): Settings {
  const fallback: Settings = { mode: 'manual', place: null, manual: 'soleil', night: false };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Settings> | null;
    if (!raw) return fallback;
    const place = raw.place && typeof raw.place.latitude === 'number' && typeof raw.place.longitude === 'number' ? raw.place : null;
    return {
      mode: raw.mode === 'real' && place ? 'real' : 'manual',
      place,
      manual: WEATHERS.includes(raw.manual as Weather) ? (raw.manual as Weather) : 'soleil',
      night: raw.night === true,
    };
  } catch {
    return fallback;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/**
 * Le panneau « Météo » : la vraie météo d'une ville, ou un temps choisi à la main
 * (avec jour ou nuit).
 */
export class WeatherPanel {
  private readonly panel: HTMLElement;
  private readonly status: HTMLElement;
  private readonly cityInput: HTMLInputElement;
  private readonly manualRow: HTMLElement;
  private readonly nightButton: HTMLButtonElement;
  private readonly realButton: HTMLButtonElement;
  private readonly manualButton: HTMLButtonElement;
  private readonly toggleButton: HTMLButtonElement;
  private settings = loadSettings();
  private timer: number | undefined;
  private readonly sky: Sky;

  constructor(sky: Sky, toggleButton: HTMLButtonElement) {
    this.sky = sky;
    this.toggleButton = toggleButton;
    this.panel = el('div', 'weather-panel');

    const modes = el('div', 'options');
    this.realButton = el('button', '', '📍 Vraie météo');
    this.manualButton = el('button', '', '🎨 Je choisis');
    this.realButton.addEventListener('click', () => this.setMode('real'));
    this.manualButton.addEventListener('click', () => this.setMode('manual'));
    modes.append(this.realButton, this.manualButton);

    const search = el('form', 'city-search');
    this.cityInput = el('input');
    this.cityInput.type = 'text';
    this.cityInput.placeholder = 'Votre ville';
    this.cityInput.value = this.settings.place?.name ?? '';
    const go = el('button', 'primary', 'Chercher');
    go.type = 'submit';
    search.append(this.cityInput, go);
    search.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.searchCity(this.cityInput.value.trim());
    });

    this.manualRow = el('div', 'options');
    for (const w of WEATHERS) {
      const b = el('button', '', WEATHER_LABELS[w]);
      b.dataset.weather = w;
      b.addEventListener('click', () => {
        this.settings.manual = w;
        this.setMode('manual');
      });
      this.manualRow.append(b);
    }
    this.nightButton = el('button', '', '🌙 Nuit');
    this.nightButton.addEventListener('click', () => {
      this.settings.night = !this.settings.night;
      this.setMode('manual');
    });
    this.manualRow.append(this.nightButton);

    this.status = el('p', 'weather-status');
    this.panel.append(el('h3', undefined, 'Météo'), modes, search, this.manualRow, this.status);
    document.body.append(this.panel);

    toggleButton.addEventListener('click', () => this.panel.classList.toggle('open'));
    this.apply();
  }

  private setMode(mode: Settings['mode']): void {
    if (mode === 'real' && !this.settings.place) {
      this.status.textContent = 'Tapez le nom de votre ville puis « Chercher ».';
      this.cityInput.focus();
      return;
    }
    this.settings.mode = mode;
    this.apply();
  }

  private async searchCity(city: string): Promise<void> {
    if (!city) return;
    this.status.textContent = 'Recherche…';
    try {
      const place = await findPlace(city);
      if (!place) {
        this.status.textContent = `Je ne trouve pas « ${city} ».`;
        return;
      }
      this.settings.place = place;
      this.settings.mode = 'real';
      this.apply();
    } catch {
      this.status.textContent = 'Pas de connexion au service météo pour le moment.';
    }
  }

  /** Applique les réglages au ciel, les sauvegarde et met le panneau à jour. */
  private apply(): void {
    window.clearInterval(this.timer);
    const s = this.settings;
    if (s.mode === 'real' && s.place) {
      void this.refreshReal();
      this.timer = window.setInterval(() => void this.refreshReal(), REFRESH_MS);
    } else {
      this.sky.set(s.manual, !s.night);
      this.status.textContent = `${WEATHER_LABELS[s.manual]}${s.night ? ', la nuit' : ''}, choisi à la main.`;
      this.updateButton();
    }
    this.realButton.classList.toggle('active', s.mode === 'real');
    this.manualButton.classList.toggle('active', s.mode === 'manual');
    this.manualRow.querySelectorAll<HTMLButtonElement>('button[data-weather]').forEach((b) =>
      b.classList.toggle('active', s.mode === 'manual' && b.dataset.weather === s.manual),
    );
    this.nightButton.classList.toggle('active', s.mode === 'manual' && s.night);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // Stockage indisponible : tant pis.
    }
  }

  private async refreshReal(): Promise<void> {
    const place = this.settings.place;
    if (!place) return;
    try {
      const now = await fetchCurrentWeather(place);
      if (this.settings.mode !== 'real') return; // on a changé d'avis entre-temps
      this.sky.set(now.weather, now.isDay);
      const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const where = place.country ? `${place.name} (${place.country})` : place.name;
      this.status.textContent = `${where} : ${WEATHER_LABELS[now.weather]}, ${Math.round(now.temperature)} °C${now.isDay ? '' : ', il fait nuit'}. Mis à jour à ${time}.`;
      this.updateButton();
    } catch {
      this.status.textContent = 'Pas de connexion au service météo : on réessaiera plus tard.';
    }
  }

  private updateButton(): void {
    const icon = WEATHER_LABELS[this.sky.weather].split(' ')[0];
    this.toggleButton.textContent = `${this.sky.isDay ? icon : '🌙'} Météo`;
  }
}
