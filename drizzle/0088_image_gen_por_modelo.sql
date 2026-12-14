-- ADR-0064: thinking e tamanho da imagem salvos por modelo no app_config ({ [modelo]: { thinking, size } }).
-- ADD COLUMN com default constante: só catálogo, sem reescrever a tabela (uma linha). O código antigo ignora a coluna.
ALTER TABLE "app_config" ADD COLUMN "image_gen_by_model" jsonb DEFAULT '{}'::jsonb NOT NULL;
