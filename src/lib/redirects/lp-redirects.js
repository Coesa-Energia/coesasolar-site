const LP_PATHS = ['empresas', 'comercios', 'industrias']

function buildLpRedirects() {
  return LP_PATHS.map((path) => ({
    source: `/${path}`,
    destination: `https://lp.coesasolar.com.br/${path}/`,
    permanent: false,
  }))
}

module.exports = { LP_PATHS, buildLpRedirects }
