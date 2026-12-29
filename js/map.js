// Canvas rendering plus pointer input: drag stations, draw lines and rivers, pan and zoom.
// ... existing code ...
      g.fillText(town, P([Math.min(...state.home.filter(p => Math.abs(p[1] - y) < 2.5).map(p => p[0]), ...own.map(p => p[0])), 0])[0] - 55, P([0, y])[1]);
    }
  }
  state.rivers.forEach(r => { if (r.length > 1) stroke(r, color('--shore'), 17, [], true); });
  state.rivers.forEach(r => { if (r.length > 1) stroke(r, color('--water'), 13, [], true); });

  const spans = []; // bridge positions on screen
// ... existing code ...