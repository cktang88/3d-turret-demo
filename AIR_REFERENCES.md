# Flight camera air effects

The chase camera exaggerates changes in air density so they read against the sky and the ground. Real high-speed optical experiments use special lighting or imaging systems to reveal these structures. The display is an artistic approximation. It does not calculate fluid pressure or modify flight.

## Visual references

- [Daniel P. B. Smith, MIT seminar shadowgraph of a projectile in flight](https://commons.wikimedia.org/wiki/File:Shockwave.jpg) · [image studied](https://upload.wikimedia.org/wikipedia/commons/1/18/Shockwave.jpg). The sample shows a narrow high-contrast front, a much weaker set of rear waves and an uneven wake at the base. This guided the relative contrast of the two ridges.
- [Settles1, supersonic projectile shadowgram](https://commons.wikimedia.org/wiki/File:Supersonic-bullet-shadowgram-Settles.tif) · [image studied](https://upload.wikimedia.org/wikipedia/commons/8/89/Supersonic-bullet-shadowgram-Settles.tif). The sharp oblique lines stay distinct from the irregular trail at center. The renderer layers those components independently. Neither reference image is included in the app.

## Optical and flow background

- [NASA Glenn, Mach Angle](https://www.grc.nasa.gov/www/k-12/airplane/machang.html). The angle of a Mach wave varies with relative speed. The shader projects a cone, fading the visible outline as the camera moves inside it. The display omits the sharp front at subsonic speeds.
- [Schlieren photography](https://en.wikipedia.org/wiki/Schlieren_photography) and [Shadowgraph](https://en.wikipedia.org/wiki/Shadowgraph). These are distinct optical methods. For the game, refraction moves samples of the background, and paired light and dark bands retain definition where there is little texture.
- [Wake physics](https://en.wikipedia.org/wiki/Wake_(physics)) and [heat haze](https://en.wikipedia.org/wiki/Mirage#Heat_haze). Flow separation leaves disturbed air behind the body. Refractive shimmer makes distant detail appear to stretch and shake. The game approximates this with staggered moving ripples that broaden and fade downstream.

## Implementation

[airflow.js](src/airflow.js) uses the shot's camera-relative position, displayed radius, length, wind and altitude. The pattern follows playback time through the slow-motion exit and freezes on pause. [shutter.js](src/shutter.js) applies the distortion before tone mapping. The depth mask scales with the projectile and camera distance to keep the silhouette sharp. The visible air uses scene colors without an emissive trail.
