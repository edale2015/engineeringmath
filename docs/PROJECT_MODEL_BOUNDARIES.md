# Project Model Boundaries

Every project in Engineering Kingdom uses a simplified educational model. This document records the explicit model boundaries for each project.

## Notation

Each entry states:
- **Model**: What is calculated
- **Simplified from**: What the full engineering model would include
- **Not modeled**: Explicit exclusions
- **Label text**: The disclaimer shown to users

---

## Spring Shot

**Model**: Ideal projectile trajectory using spring energy → kinetic energy → parabolic flight.  
**Simplified from**: Barrel friction, air resistance during flight, non-ideal spring behavior, projectile spin.  
**Not modeled**: Drag during flight, spring hysteresis, barrel deformation.  
**Label**: "Simplified model: ideal spring, no air drag, point projectile."

## Candy Tower

**Model**: Lateral shear and overturning moment. Column axial stress. Diagonal brace shear contribution.  
**Simplified from**: Full finite-element frame analysis, connection flexibility, material nonlinearity, second-order P-Δ effects.  
**Not modeled**: Buckling length corrections beyond simple proxy, torsion, connection detail failure.  
**Label**: "Simplified model: rigid joints, first-order analysis only."

## Beam Bridge

**Model**: Simply supported or multi-span beam. Midspan moment for symmetric point load. Euler-Bernoulli deflection.  
**Simplified from**: Continuous beam effects, shear lag, deck-composite action, dynamic vehicle loading.  
**Not modeled**: Fatigue, secondary moments, cable-deck interaction.  
**Label**: "Simplified model: Euler-Bernoulli beam, static loads only."

## Suspension Bridge

**Model**: Parabolic cable shape under uniform load. Cable tension from horizontal thrust. Tower axial compression.  
**Simplified from**: Catenary under concentrated loads, cable-deck interaction, aerodynamic flutter, anchorage soil interaction.  
**Not modeled**: Cable sag under moving loads, wind-induced oscillation, secondary cable effects.  
**Label**: "Simplified model: uniform load parabolic cable, no aerodynamics."

## Sailboat

**Model**: Archimedes buoyancy vs. displacement weight. Static heel angle from metacentric height.  
**Simplified from**: Dynamic wave loading, free-surface effect of ballast, appendage drag, sail aerodynamics.  
**Not modeled**: Dynamic stability, broaching, wave-induced motions.  
**Label**: "Simplified model: static buoyancy and heel only."

## Submarine

**Model**: Net vertical force = buoyancy − weight. Ballast mass to achieve neutral buoyancy.  
**Simplified from**: Hydrodynamic drag, depth-pressure hull yield, dynamic dive/ascent, thruster interaction.  
**Not modeled**: Pressure vessel buckling, dynamic control surfaces, flow separation.  
**Label**: "Simplified model: static buoyancy balance, hull pressure proxy only."

## Blimp

**Model**: Buoyant lift = (ρ_air − ρ_gas) × V × g. Thrust vs. drag equilibrium.  
**Simplified from**: Envelope structural integrity, gas permeability, atmospheric pressure variation with altitude.  
**Not modeled**: Envelope stress, gas leakage, altitude-dependent density changes.  
**Label**: "Simplified model: constant atmospheric density, rigid envelope."

## Airplane

**Model**: Lift = ½ρC_L A v², Drag = ½ρC_D A v², glide ratio = C_L/C_D.  
**Simplified from**: Compressibility, spanwise lift distribution, induced drag variation, structural aeroelasticity.  
**Not modeled**: Mach effects, propeller-wake interaction, gust response dynamics.  
**Label**: "Simplified model: thin-airfoil coefficients, incompressible flow."

## Helicopter

**Model**: Actuator disk thrust T = C_T ρ (ΩR)² A, induced power P_i = T^1.5 / √(2ρA).  
**Simplified from**: Blade element theory, tip losses, ground effect, retreating blade stall.  
**Not modeled**: Blade flapping, vibration, vortex ring state.  
**Label**: "Simplified model: actuator disk, hover only."

## Quadcopter

**Model**: Total thrust = 4 × per-motor thrust. Flight time = battery energy / hover power.  
**Simplified from**: Blade element momentum, attitude control dynamics, motor ESC response, battery sag.  
**Not modeled**: Control authority, roll/pitch response, propeller wash interaction.  
**Label**: "Simplified model: hover equilibrium only, no control dynamics."

## Rocket

**Model**: Tsiolkovsky rocket equation Δv = v_e ln(m₀/m_f). Constant drag coefficient.  
**Simplified from**: Variable thrust profile, atmospheric density variation, structural loads, staging dynamics.  
**Not modeled**: Combustion instability, nozzle exit area optimization, flexible body modes.  
**Label**: "Simplified model: Tsiolkovsky equation, constant gravity and drag."

## Launch Controller

**Model**: Ohm's law V = IR, power P = I²R, energy E = Pt.  
**Simplified from**: Wire inductance, temperature-dependent resistance, battery internal resistance sag curve.  
**Not modeled**: Transient inrush current, EMI, connector resistance.  
**Label**: "Simplified model: DC circuit, constant resistance."

## Catapults

**Model**: Gravitational PE of counterweight → KE of projectile via efficiency factor. Projectile range from launch KE.  
**Simplified from**: Arm flexibility, sling geometry optimization, air resistance on projectile, pivot friction.  
**Not modeled**: Frame dynamic loads, arm fatigue, sling aerodynamics.  
**Label**: "Simplified model: rigid arm, energy efficiency factor only."

## Hydraulic Arm

**Model**: Pascal's law: P = F_in/A_in, F_out = P × A_out. Torque = F × moment arm.  
**Simplified from**: Fluid compressibility, seal friction, pipe losses, cylinder cushioning.  
**Not modeled**: Flow velocity, pressure drop through valves, thermal expansion.  
**Label**: "Simplified model: incompressible fluid, ideal seals."

## Water Turbine

**Model**: Available hydraulic power P_hydro = ρgQh. Turbine output P = η × P_hydro.  
**Simplified from**: Blade profile optimization, cavitation, runner speed regulation, draft tube effects.  
**Not modeled**: Flow separation, bearing friction variation, tailwater submergence.  
**Label**: "Simplified model: fixed efficiency factor, no cavitation."

## Gear Train

**Model**: Speed ratio N₂/N₁, torque ratio reciprocal of speed ratio times efficiency.  
**Simplified from**: Tooth profile stress (Hertzian contact), dynamic load factor, lubrication film.  
**Not modeled**: Gear noise, wear rate, thermal expansion of shaft.  
**Label**: "Simplified model: kinematic gear ratios, constant efficiency."

## Pendulum Clock

**Model**: Period T = 2π√(L/g). Damping via linear drag coefficient.  
**Simplified from**: Amplitude-dependent period correction, escapement impulse timing, temperature-dependent length change.  
**Not modeled**: Circular error (large-angle correction), pivot bearing friction, oil viscosity change.  
**Label**: "Simplified model: small-angle approximation, linear damping."

## Crane

**Model**: Overturning moment = load × reach vs. restoring moment = counterweight × d + self-weight × centroid.  
**Simplified from**: Structural frame analysis of boom, dynamic swing loads, foundation soil interaction.  
**Not modeled**: Boom vibration, slew acceleration effects, hook block inertia.  
**Label**: "Simplified model: static moment equilibrium only."

## Rube Goldberg

**Model**: Energy cascade E_n = E_{n−1} × η_n. Final stage must have E_final > E_required.  
**Simplified from**: Individual mechanism physics, precise timing, path geometry.  
**Not modeled**: Jitter and variability, air resistance on each stage, contact mechanics.  
**Label**: "Simplified model: energy cascade with fixed stage efficiencies."
