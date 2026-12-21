/**
 * Les porte-monnaie : chaque personnage a le sien, avec de l'argent pour de faux
 * et un sac où vont ses achats. Tout est gardé dans le navigateur.
 */
const STORAGE_KEY = 'sposific.wallet.v1';
const START_MONEY = 100;
export const CASH_WITHDRAWAL = 50;
const MAX_MONEY = 2000;

interface Purse {
  money: number;
  bag: string[];
}

export class Wallet {
  private purses: Record<string, Purse> = {};
  onChange: () => void = () => {};

  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, Partial<Purse>>;
      for (const [name, p] of Object.entries(raw)) {
        if (typeof p?.money === 'number' && Number.isFinite(p.money)) {
          this.purses[name] = { money: Math.max(0, Math.min(MAX_MONEY, Math.round(p.money))), bag: Array.isArray(p.bag) ? p.bag.filter((b) => typeof b === 'string').slice(-50) : [] };
        }
      }
    } catch {
      // Sauvegarde illisible : chacun repart avec son argent de départ.
    }
  }

  private purse(name: string): Purse {
    let p = this.purses[name];
    if (!p) {
      p = { money: START_MONEY, bag: [] };
      this.purses[name] = p;
    }
    return p;
  }

  money(name: string): number {
    return this.purse(name).money;
  }

  bag(name: string): readonly string[] {
    return this.purse(name).bag;
  }

  /** Payer : faux si l'argent manque (rien n'est retiré). */
  pay(name: string, price: number, item: string): boolean {
    const p = this.purse(name);
    if (p.money < price) return false;
    p.money -= price;
    p.bag = [...p.bag, item].slice(-50);
    this.save();
    return true;
  }

  /** Le distributeur donne un billet, sans dépasser un plafond. */
  withdraw(name: string): number {
    const p = this.purse(name);
    const amount = Math.min(CASH_WITHDRAWAL, MAX_MONEY - p.money);
    p.money += amount;
    this.save();
    return amount;
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.purses));
    } catch {
      // Stockage plein ou désactivé : tant pis.
    }
    this.onChange();
  }
}
