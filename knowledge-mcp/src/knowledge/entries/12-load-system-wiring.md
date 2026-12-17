### 3.2. What Gets Wired Up Automatically

- All domains and their layers (models, services, features, entries)
- Context propagation (config, loggers, crossLayerProps)
- Logging setup for all layers
- Model factories and CRUDs if enabled
- Domain `config.schema` validation after globals run

**AI CALLOUT:** This automation prevents misconfiguration and reduces boilerplate. Always use the system loader. If you skip this, you will break traceability, logging, and system conventions. Globals mutate first; domain schemas validate the post-globals config before layers start.
