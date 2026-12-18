export function parameterize(sql) {
	let index = 0
	return sql.replace(/\?/g, () => `$${++index}`)
}

export function createPostgresDatabase(pool) {
	return {
		prepare(sql) {
			return {
				bind(...values) {
					return {
						async first() {
							const result = await pool.query(parameterize(sql), values)
							return result.rows[0] ?? null
						},
					}
				},
			}
		},
	}
}
