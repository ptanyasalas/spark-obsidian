import { App, Modal, Notice, Plugin, TFile, requestUrl } from 'obsidian';
import {
	DEFAULT_SETTINGS,
	OllamaSpotlightSettings,
	OllamaSpotlightSettingTab,
} from './settings';

export default class OllamaSpotlightPlugin extends Plugin {
	settings: OllamaSpotlightSettings = { ...DEFAULT_SETTINGS };

	async onload() {
		await this.loadSettings();

		this.addSettingTab(new OllamaSpotlightSettingTab(this.app, this));

		this.addCommand({
			id: 'open-ollama-spotlight',
			name: 'Editar el document amb ollama',
			callback: () => {
				if (!this.settings.model) {
					new Notice(
						'Configura primer un model als ajustos del plugin.',
					);
					return;
				}
				const activeFile = this.app.workspace.getActiveFile();
				if (!activeFile) {
					new Notice('No hi ha cap nota oberta.');
					return;
				}
				new SpotlightPromptModal(
					this.app,
					activeFile,
					this.settings,
				).open();
			},
		});
	}

	async loadSettings() {
		const savedData: unknown = await this.loadData();
		const savedSettings =
			typeof savedData === 'object' && savedData !== null
				? savedData
				: {};
		const ollamaUrl =
			'ollamaUrl' in savedSettings &&
			typeof savedSettings.ollamaUrl === 'string' &&
			savedSettings.ollamaUrl.trim()
				? savedSettings.ollamaUrl.trim().replace(/\/+$/, '')
				: DEFAULT_SETTINGS.ollamaUrl;
		const model =
			'model' in savedSettings &&
			typeof savedSettings.model === 'string'
				? savedSettings.model.trim()
				: DEFAULT_SETTINGS.model;

		this.settings = { ollamaUrl, model };
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

class SpotlightPromptModal extends Modal {
	file: TFile;
	settings: OllamaSpotlightSettings;

	constructor(app: App, file: TFile, settings: OllamaSpotlightSettings) {
		super(app);
		this.file = file;
		this.settings = settings;
	}

	onOpen() {
		const { modalEl, containerEl } = this;
		modalEl.empty();

		containerEl.addClass('ollama-spotlight-container');
		modalEl.addClass('ollama-spotlight-modal');

		const input = modalEl.createEl('input', {
			type: 'text',
			cls: 'ollama-spotlight-input',
			placeholder: 'Write your prompt here',
		});

		input.focus();

		input.addEventListener('keydown', (e: KeyboardEvent) => {
			if (e.key === 'Enter' && !e.shiftKey) {
				e.preventDefault();
				const userPrompt = input.value.trim();
				if (!userPrompt) return;

				this.close();
				void this.processDocument(userPrompt);
			}
		});
	}

	async processDocument(userPrompt: string) {
		const notice = new Notice(
			`Processant amb ${this.settings.model}...`,
			0,
		);

		try {
			const currentContent = await this.app.vault.read(this.file);

			const fullPrompt = `Ets un editor expert. Aplica la instrucció següent al document proporcionat.
Respon ÚNICAMENT amb el resultat final en format Markdown, sense introduccions, cometes ni explicacions addicionals.

INSTRUCCIÓ: ${userPrompt}

DOCUMENT:
${currentContent}`;

			const response = await requestUrl({
				url: `${this.settings.ollamaUrl}/api/generate`,
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model: this.settings.model,
					prompt: fullPrompt,
					stream: false,
				}),
			});

			const responseBody: unknown = response.json;
			const newContent =
				typeof responseBody === 'object' &&
				responseBody !== null &&
				'response' in responseBody &&
				typeof responseBody.response === 'string'
					? responseBody.response
					: undefined;

			if (newContent?.trim()) {
				await this.app.vault.modify(this.file, newContent.trim());
				new Notice('Nota actualitzada correctament.');
			} else {
				new Notice('Ollama ha retornat una resposta buida.');
			}
		} catch (error) {
			console.error(error);
			new Notice(`Error connectant amb Ollama (${this.settings.model}).`);
		} finally {
			notice.hide();
		}
	}

	onClose() {
		this.modalEl.empty();
	}
}
