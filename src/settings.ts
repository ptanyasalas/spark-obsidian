import { App, Notice, PluginSettingTab, Setting, requestUrl } from 'obsidian';
import type OllamaSpotlightPlugin from './main';

export interface OllamaSpotlightSettings {
	ollamaUrl: string;
	model: string;
}

export const DEFAULT_SETTINGS: OllamaSpotlightSettings = {
	ollamaUrl: 'http://127.0.0.1:11434',
	model: '',
};

export class OllamaSpotlightSettingTab extends PluginSettingTab {
	plugin: OllamaSpotlightPlugin;

	constructor(app: App, plugin: OllamaSpotlightPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		void this.renderSettings().catch((error: unknown) => {
			console.error(error);
			new Notice("No s'han pogut carregar els ajustos d'ollama.");
		});
	}

	private async renderSettings(): Promise<void> {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("URL d'ollama")
			.setDesc("Adreça del servidor local d'ollama")
			.addText((text) =>
				text
					.setValue(this.plugin.settings.ollamaUrl)
					.onChange(async (value) => {
						this.plugin.settings.ollamaUrl =
							value.trim() || 'http://127.0.0.1:11434';
						await this.plugin.saveSettings();
					}),
			);

		// Intentem obtenir la llista de models instal·lats a Ollama
		let installedModels: string[] = [];
		try {
			const res = await requestUrl({
				url: `${this.plugin.settings.ollamaUrl}/api/tags`,
				method: 'GET',
			});
			const responseBody: unknown = res.json;
			installedModels = getInstalledModelNames(responseBody);
		} catch (error) {
			console.warn("No s'han pogut carregar els models d'ollama:", error);
		}

		const modelSetting = new Setting(containerEl)
			.setName("Model d'ollama")
			.setDesc(
				installedModels.length > 0
					? 'Selecciona un dels models instal·lats al teu equip.'
					: "No s'ha pogut connectar amb ollama per llistar models. Escriu el nom manualment (ex: llama3.2).",
			);

		if (installedModels.length > 0) {
			// Si encara no hi ha model seleccionat o l'antic no existeix, agafem el primer disponible
			if (
				!this.plugin.settings.model ||
				!installedModels.includes(this.plugin.settings.model)
			) {
				const firstModel = installedModels[0];
				if (firstModel !== undefined) {
					this.plugin.settings.model = firstModel;
					await this.plugin.saveSettings();
				}
			}

			modelSetting.addDropdown((dropdown) => {
				installedModels.forEach((modelName) => {
					dropdown.addOption(modelName, modelName);
				});
				dropdown
					.setValue(this.plugin.settings.model)
					.onChange(async (value) => {
						this.plugin.settings.model = value;
						await this.plugin.saveSettings();
					});
			});
		} else {
			modelSetting.addText((text) =>
				text
					.setPlaceholder('llama3.2')
					.setValue(this.plugin.settings.model)
					.onChange(async (value) => {
						this.plugin.settings.model = value.trim();
						await this.plugin.saveSettings();
					}),
			);
		}
	}
}

function getInstalledModelNames(value: unknown): string[] {
	if (
		typeof value !== 'object' ||
		value === null ||
		!('models' in value) ||
		!Array.isArray(value.models)
	) {
		return [];
	}

	const models = value.models as unknown[];
	const names: string[] = [];
	for (const model of models) {
		if (
			typeof model === 'object' &&
			model !== null &&
			'name' in model &&
			typeof model.name === 'string'
		) {
			names.push(model.name);
		}
	}

	return names;
}
