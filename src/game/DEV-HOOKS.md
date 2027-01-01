# Development checks

`window.__voltOnline` exists only in development. It reports local position,
network state, simulation actors and the actual remote model positions/visibility.
`prepareShot()` and `targetLane()` place two test players in a clear lane and remove
spawn shields for a keyboard-fire damage/respawn test. Neither exists in published builds.
Use normal keyboard input to test movement and firing after setting the fixture.