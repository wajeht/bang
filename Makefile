DC := docker compose --profile dev
EXEC := $(DC) exec dev

.PHONY: up up-d down restart log shell test lint format typecheck build check

up:
	@$(DC) up --build --renew-anon-volumes dev

up-d:
	@$(DC) up --build --renew-anon-volumes --wait -d dev

down:
	@$(DC) down

restart:
	@$(DC) restart dev

log:
	@$(DC) logs -f dev

shell:
	@$(EXEC) sh

test lint format typecheck build check:
	@$(EXEC) bun run $@

