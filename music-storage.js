/**
 * music-storage.js
 * IndexedDB를 사용한 음악 파일 로컬 저장 시스템
 */

const MusicStorage = {
	dbName: 'GalleryMusicDB',
	dbVersion: 1,
	storeName: 'musicFiles',
	db: null,

	/**
	 * IndexedDB 초기화
	 */
	async init() {
		return new Promise((resolve, reject) => {
			const request = indexedDB.open(this.dbName, this.dbVersion);

			request.onerror = () => {
				console.error('IndexedDB 열기 실패:', request.error);
				reject(request.error);
			};

			request.onsuccess = () => {
				this.db = request.result;
				console.log('✅ IndexedDB 초기화 완료');
				resolve(this.db);
			};

			request.onupgradeneeded = (event) => {
				const db = event.target.result;

				// 기존 store가 있으면 삭제
				if (db.objectStoreNames.contains(this.storeName)) {
					db.deleteObjectStore(this.storeName);
				}

				// 새로운 store 생성
				const objectStore = db.createObjectStore(this.storeName, { keyPath: 'id' });
				objectStore.createIndex('timestamp', 'timestamp', { unique: false });

				console.log('📦 IndexedDB 스토어 생성 완료');
			};
		});
	},

	/**
	 * 음악 파일 저장
	 * @param {File} file - 저장할 음악 파일
	 * @param {number} index - 플레이리스트 인덱스
	 */
	async saveMusic(file, index = 0) {
		if (!this.db) await this.init();

		return new Promise((resolve, reject) => {
			const transaction = this.db.transaction([this.storeName], 'readwrite');
			const store = transaction.objectStore(this.storeName);

			// 기존 음악 삭제 (한 곡만 저장)
			const clearRequest = store.clear();

			clearRequest.onsuccess = () => {
				// 새 음악 저장
				const musicData = {
					id: 'current_music',
					file: file,
					fileName: file.name,
					fileType: file.type,
					fileSize: file.size,
					index: index,
					timestamp: Date.now()
				};

				const addRequest = store.add(musicData);

				addRequest.onsuccess = () => {
					console.log(`💾 음악 저장 완료: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`);
					resolve(musicData);
				};

				addRequest.onerror = () => {
					console.error('음악 저장 실패:', addRequest.error);
					reject(addRequest.error);
				};
			};

			clearRequest.onerror = () => {
				console.error('기존 음악 삭제 실패:', clearRequest.error);
				reject(clearRequest.error);
			};
		});
	},

	/**
	 * 저장된 음악 파일 불러오기
	 */
	async loadMusic() {
		if (!this.db) await this.init();

		return new Promise((resolve, reject) => {
			const transaction = this.db.transaction([this.storeName], 'readonly');
			const store = transaction.objectStore(this.storeName);
			const request = store.get('current_music');

			request.onsuccess = () => {
				const result = request.result;
				if (result) {
					console.log(`📂 저장된 음악 발견: ${result.fileName} (${(result.fileSize / 1024 / 1024).toFixed(2)} MB)`);
					resolve(result);
				} else {
					console.log('저장된 음악 없음');
					resolve(null);
				}
			};

			request.onerror = () => {
				console.error('음악 불러오기 실패:', request.error);
				reject(request.error);
			};
		});
	},

	/**
	 * 저장된 음악 삭제
	 */
	async deleteMusic() {
		if (!this.db) await this.init();

		return new Promise((resolve, reject) => {
			const transaction = this.db.transaction([this.storeName], 'readwrite');
			const store = transaction.objectStore(this.storeName);
			const request = store.clear();

			request.onsuccess = () => {
				console.log('🗑️ 저장된 음악 삭제 완료');
				resolve();
			};

			request.onerror = () => {
				console.error('음악 삭제 실패:', request.error);
				reject(request.error);
			};
		});
	},

	/**
	 * 저장 공간 정보 확인
	 */
	async getStorageInfo() {
		if (!this.db) await this.init();

		return new Promise((resolve, reject) => {
			const transaction = this.db.transaction([this.storeName], 'readonly');
			const store = transaction.objectStore(this.storeName);
			const request = store.getAll();

			request.onsuccess = () => {
				const files = request.result;
				const totalSize = files.reduce((sum, item) => sum + (item.fileSize || 0), 0);

				const info = {
					count: files.length,
					totalSize: totalSize,
					totalSizeMB: (totalSize / 1024 / 1024).toFixed(2),
					files: files.map(f => ({
						name: f.fileName,
						size: (f.fileSize / 1024 / 1024).toFixed(2) + ' MB',
						timestamp: new Date(f.timestamp).toLocaleString()
					}))
				};

				resolve(info);
			};

			request.onerror = () => {
				reject(request.error);
			};
		});
	}
};

// 전역 노출
window.MusicStorage = MusicStorage;

console.log('🎵 Music Storage Module Loaded');
