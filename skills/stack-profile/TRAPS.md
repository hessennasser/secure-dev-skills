# Known traps

Examples, not a list of supported stacks. Each was checked against its official page in December 2026. Confirm it for the installed version before relying on it.

| Stack | Trap | Rule | Official page |
|---|---|---|---|
| TypeORM | In 0.3 an `undefined` value in `where` is dropped, so the filter disappears | A3 | https://typeorm.io/docs/data-source/null-and-undefined-handling |
| Prisma | `undefined` in a filter means "no filter" unless `strictUndefinedChecks` is on | A3 | https://www.prisma.io/docs/orm/prisma-client/special-fields-and-types/null-and-undefined |
| Mongoose | A request object can carry query operators into a filter; see `sanitizeFilter` | N2 | https://mongoosejs.com/docs/guide.html |
| Laravel | Mass assignment is only as narrow as `$fillable` or `$guarded` | A6 | https://laravel.com/docs/eloquent |
| Rails | Parameters are filtered by strong parameters only where they are used; `raw` and `html_safe` skip escaping | A6, B2 | https://guides.rubyonrails.org/security.html |
| Django | `DEBUG` and other development settings must change; `manage.py check --deploy` reports them | S2 | https://docs.djangoproject.com/en/stable/howto/deployment/checklist/ |
| Flask | Routes are open until each view checks. Text placed in the source given to `render_template_string` is run as template code; pass it as a variable. Request size and form limits, and the cookie flags, depend on the version and must be set | A1, N2, R1, B1 | https://flask.palletsprojects.com/en/stable/web-security/ |
| Python with PyYAML | `yaml.load` with an unsafe loader can run code in every version; use `safe_load` | N2 | https://pyyaml.org/wiki/PyYAMLDocumentation |
| FastAPI | The response holds what the function returns unless a response model filters it | D1 | https://fastapi.tiangolo.com/tutorial/response-model/ |
| Spring Boot | Actuator endpoints can carry sensitive information once they are exposed | P1, D3 | https://docs.spring.io/spring-boot/reference/actuator/endpoints.html |
| ASP.NET Core | Binding a request to an entity allows overposting | A6 | https://learn.microsoft.com/en-us/aspnet/core/data/ef-mvc/crud |
| Go | `text/template` does not escape HTML; `html/template` does | B2 | https://pkg.go.dev/html/template |
| Next.js | A check in middleware or proxy is optimistic; the data access layer must check again | A4, B4 | https://nextjs.org/docs/app/guides/authentication |
| Express with Multer | Several upload limits are `Infinity` by default | R1 | https://github.com/expressjs/multer |
| WordPress | A nonce is not authorization; use `current_user_can()` as well | A2, B1 | https://developer.wordpress.org/apis/security/nonces/ |
| Supabase | A table in an exposed schema needs row level security; the `service_role` key bypasses it | A1, S1 | https://supabase.com/docs/guides/database/postgres/row-level-security |
| Firebase | Rules left open give everyone the data | A1 | https://firebase.google.com/docs/rules/insecure-rules |
| Docker on Linux | Published ports are not stopped by `ufw` | P1 | https://docs.docker.com/engine/network/packet-filtering-firewalls/ |
