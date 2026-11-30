package com.parkingspot.infrastructure.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    OpenAPI parkingSpotOpenApi() {
        return new OpenAPI().info(new Info()
                .title("Parking Spot API")
                .description("API inicial del proyecto Parking Spot.")
                .version("0.0.1"));
    }
}
