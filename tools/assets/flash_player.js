(function() {
  window.MH.matrixRain();

  const arcadeGames = {
    arcade_1942: '1942',
    arcade_invaders: 'Space Invaders',
    arcade_20pacgal: 'Ms. Pac-Man / Galaga'
  };
  const arcadeSelect = document.getElementById('arcade-game');
  const arcadeCustom = document.getElementById('arcade-custom');
  const arcadeFrame = document.getElementById('arcade-frame');
  function resolveId() {
    if (arcadeSelect.value === 'custom') return (arcadeCustom.value || '').trim();
    return arcadeSelect.value;
  }
  function loadArcadeGame() {
    const id = resolveId();
    if (!id) return;
    const title = arcadeGames[id] || id;
    const url = 'https://archive.org/embed/' + encodeURIComponent(id);
    arcadeFrame.src = url;
    arcadeFrame.title = title;
  }
  document.getElementById('arcade-load').addEventListener('click', loadArcadeGame);
  arcadeSelect.addEventListener('change', loadArcadeGame);
  document.getElementById('arcade-fullscreen').addEventListener('click', function() {
    const el = arcadeFrame;
    if (el.requestFullscreen) el.requestFullscreen();
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  });
})();
