// Forge only uses LOCAL notifications (the rest-timer cue) — never remote APNs push.
// Prebuild nonetheless emits the `aps-environment` (Push Notifications) entitlement, which a
// free Apple ID cannot sign. Strip it so the app signs on a personal team. Local notifications
// do not require this entitlement, so removing it costs us nothing.
const { withEntitlementsPlist } = require('expo/config-plugins')

module.exports = function withNoPushEntitlement(config) {
  return withEntitlementsPlist(config, (cfg) => {
    delete cfg.modResults['aps-environment']
    return cfg
  })
}
