# Quantum Link Browser Demo

A read-only Web Serial RFCOMM LinkParams probe for the Quantum Link project. This demo does not authenticate to the watch or transfer files. It needs HTTPS, a supported Chromium browser and a compatible paired watch. Hardware behavior has not been verified.

Run `node test.mjs` for host-only framing tests. The code is distributed under AGPL-3.0; see LICENSE.

The diagnostics panel records browser capabilities, selected service, connection stages, elapsed times and errors. Use the copy button to share the log. The user-agent and page URL are included; device names, Bluetooth addresses and payloads are not intentionally recorded. Run `node diagnostics-test.mjs` for the simulated open-error and clipboard test.
