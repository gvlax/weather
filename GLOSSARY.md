# Weather

A weather service that looks up a place by name and shows its forecast, including a browser dashboard of IMGW weather maps.

## Language

**Place**:
A city in a country, resolved to geographic coordinates.
_Avoid_: Location

**Layer**:
One kind of weather information shown on an IMGW map: rain, temperature, wind speed or cloud cover.
_Avoid_: Parameter, param

**Frame**:
One map panel of the **Dashboard** that shows one **Layer** for a **Place**.
_Avoid_: Panel, iframe

**Dashboard**:
The browser page for a **Place**, made up of **Frames**.
_Avoid_: Forecast page

**Step**:
One forecast time offered by IMGW and shared by all four **Layers**.
_Avoid_: Frame (taken), timestamp, time step

**Time bar**:
The **Dashboard** control that picks the current **Step**: play button, slider, scale and time label.
_Avoid_: Timeline, player
