const cache = {
  prefixo: "trilha:",

  salvar(chave, valor, minutos = 5) {
    try {
      const item = { valor, expira: Date.now() + minutos * 60000 };
      localStorage.setItem(this.prefixo + chave, JSON.stringify(item));
    } catch (e) {
      console.warn("Não foi possível salvar no cache", e);
    }
  },

  ler(chave) {
    try {
      const item = JSON.parse(localStorage.getItem(this.prefixo + chave));
      if (!item) return null;
      if (item.expira < Date.now()) {
        localStorage.removeItem(this.prefixo + chave);
        return null;
      }
      return item.valor;
    } catch (e) {
      return null;
    }
  },

  apagar(chave) {
    try {
      localStorage.removeItem(this.prefixo + chave);
    } catch (e) {}
  },

  limpar() {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(this.prefixo))
        .forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
  },
};
